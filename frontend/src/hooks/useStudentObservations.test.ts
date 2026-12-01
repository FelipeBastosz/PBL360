import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import type {
  BehaviorTag,
  ObservationItem,
  StudentObservationsResponse,
} from '@/types/observation';
import { useStudentObservations } from './useStudentObservations';

vi.mock('@/services/observation.service');

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const mockTags = [
  { id: 't1', nome: 'Atraso' },
  { id: 't2', nome: 'Colaboração em Equipe' },
];

describe('useStudentObservations', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('does not call API when studentId is null or enabled is false', () => {
    const { result: r1 } = renderHook(() => useStudentObservations('s1', null));
    const { result: r2 } = renderHook(() =>
      useStudentObservations('s1', 'st1', { enabled: false }),
    );

    expect(observationService.listTags).not.toHaveBeenCalled();
    expect(observationService.listStudentObservations).not.toHaveBeenCalled();
    expect(r1.current.isLoading).toBe(false);
    expect(r2.current.isLoading).toBe(false);
  });

  it('skips listTags when includeCatalog is false and resolves names from observations', async () => {
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [
        {
          id: 'obs-1',
          marcacoes: [{ id: 'old-tag', nome: 'Tag Excluída' }],
          texto: null,
          criadaEm: '2026-11-29T10:00:00.000Z',
        },
      ],
      contagem: { 'old-tag': 2 },
    });

    const { result } = renderHook(() =>
      useStudentObservations('s1', 'st1', { includeCatalog: false }),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(observationService.listTags).not.toHaveBeenCalled();
    expect(result.current.totalCount).toBe(2);
    expect(result.current.recordedEntries).toEqual([
      { id: 'old-tag', nome: 'Tag Excluída', count: 2, canIncrement: false },
    ]);
  });

  it('rolls back incrementTag and sets actionError on API failure', async () => {
    vi.mocked(observationService.listTags).mockResolvedValue(mockTags);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [],
      contagem: {},
    });
    vi.mocked(observationService.registerObservation).mockRejectedValue(
      new ApiError(500, ['Erro de rede.']),
    );

    const { result } = renderHook(() => useStudentObservations('s1', 'st1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const res = await result.current.incrementTag('t1');
      expect(res.ok).toBe(false);
    });

    expect(result.current.totalCount).toBe(0);
    expect(result.current.recordedEntries).toEqual([]);
    expect(result.current.actionError?.message).toBe('Erro de rede.');
  });

  it('undoes newest-first observation and rolls back on 403 co-tutor error', async () => {
    vi.mocked(observationService.listTags).mockResolvedValue(mockTags);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [
        {
          id: 'obs-new',
          marcacoes: [{ id: 't1', nome: 'Atraso' }],
          texto: null,
          criadaEm: '2026-11-29T11:00:00.000Z',
        },
        {
          id: 'obs-old',
          marcacoes: [{ id: 't1', nome: 'Atraso' }],
          texto: null,
          criadaEm: '2026-11-29T10:00:00.000Z',
        },
      ],
      contagem: { t1: 2 },
    });
    vi.mocked(observationService.undoObservation).mockRejectedValueOnce(
      new ApiError(403, ['Só quem registrou a observação pode desfazê-la.']),
    );

    const { result } = renderHook(() => useStudentObservations('s1', 'st1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const res = await result.current.decrementTag('t1');
      expect(res.ok).toBe(false);
    });

    expect(observationService.undoObservation).toHaveBeenCalledWith('obs-new');
    expect(result.current.counts.t1).toBe(2);
    expect(result.current.observations.map((o) => o.id)).toEqual(['obs-new', 'obs-old']);
    expect(result.current.actionError?.message).toBe(
      'Só quem registrou a observação pode desfazê-la.',
    );
  });

  it('handles createAndMarkTag success and 409 duplicate tag error', async () => {
    vi.mocked(observationService.listTags).mockResolvedValue(mockTags);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [],
      contagem: {},
    });
    vi.mocked(observationService.createTag)
      .mockRejectedValueOnce(new ApiError(409, ['Você já tem uma marcação com esse nome.']))
      .mockResolvedValueOnce({ id: 't3', nome: 'Iniciativa' });
    vi.mocked(observationService.registerObservation).mockResolvedValue({
      id: 'obs-3',
      marcacoes: [{ id: 't3', nome: 'Iniciativa' }],
      texto: null,
      criadaEm: '2026-11-29T12:00:00.000Z',
    });

    const { result } = renderHook(() => useStudentObservations('s1', 'st1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const fail = await result.current.createAndMarkTag('Atraso');
      expect(fail.ok).toBe(false);
    });
    expect(result.current.actionError?.message).toBe('Você já tem uma marcação com esse nome.');

    await act(async () => {
      const ok = await result.current.createAndMarkTag('Iniciativa');
      expect(ok.ok).toBe(true);
    });
    expect(result.current.actionError).toBeNull();
    expect(result.current.totalCount).toBe(1);
    expect(result.current.recordedEntries[0]).toEqual({
      id: 't3',
      nome: 'Iniciativa',
      count: 1,
      canIncrement: true,
    });
  });

  it('isolates pendingTagId, isCreatingTag, actionError and stale responses on rapid A -> B switch', async () => {
    const fetchA = deferred<StudentObservationsResponse>();
    const fetchB = deferred<StudentObservationsResponse>();
    const registerA = deferred<ObservationItem>();
    const createTagA = deferred<BehaviorTag>();
    const createTagB = deferred<BehaviorTag>();
    const registerB = deferred<ObservationItem>();

    vi.mocked(observationService.listTags).mockResolvedValue(mockTags);
    vi.mocked(observationService.listStudentObservations)
      .mockReturnValueOnce(fetchA.promise)
      .mockReturnValueOnce(fetchB.promise);
    vi.mocked(observationService.registerObservation)
      .mockReturnValueOnce(registerA.promise)
      .mockReturnValueOnce(registerB.promise);
    vi.mocked(observationService.createTag)
      .mockReturnValueOnce(createTagA.promise)
      .mockReturnValueOnce(createTagB.promise);

    const { result, rerender } = renderHook(
      ({ studentId }) => useStudentObservations('s1', studentId),
      {
        initialProps: { studentId: 'student-a' },
      },
    );

    await act(async () => {
      fetchA.resolve({
        observacoes: [
          {
            id: 'obs-a',
            marcacoes: [{ id: 't1', nome: 'Atraso' }],
            texto: null,
            criadaEm: '2026-11-29T10:00:00.000Z',
          },
        ],
        contagem: { t1: 1 },
      });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let incPromise!: Promise<unknown>;
    let createPromiseA!: Promise<unknown>;
    act(() => {
      incPromise = result.current.incrementTag('t1');
      createPromiseA = result.current.createAndMarkTag('Nova A');
    });
    expect(result.current.pendingTagId).toBe('t1');
    expect(result.current.isCreatingTag).toBe(true);

    rerender({ studentId: 'student-b' });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.observations).toEqual([]);
    expect(result.current.pendingTagId).toBeNull();
    expect(result.current.isCreatingTag).toBe(false);
    expect(result.current.actionError).toBeNull();

    await act(async () => {
      fetchB.resolve({ observacoes: [], contagem: {} });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let createPromiseB!: Promise<unknown>;
    act(() => {
      createPromiseB = result.current.createAndMarkTag('Nova B');
    });
    expect(result.current.isCreatingTag).toBe(true);

    // Late rejection from A must not clear B's isCreatingTag or leak A's actionError into B.
    await act(async () => {
      registerA.reject(new ApiError(500, ['Erro de A']));
      createTagA.reject(new ApiError(409, ['Duplicada em A']));
      await Promise.all([incPromise, createPromiseA]);
    });

    expect(result.current.isCreatingTag).toBe(true);
    expect(result.current.actionError).toBeNull();
    expect(result.current.counts).toEqual({});

    await act(async () => {
      createTagB.resolve({ id: 'tb', nome: 'Nova B' });
      registerB.resolve({
        id: 'obs-b',
        marcacoes: [{ id: 'tb', nome: 'Nova B' }],
        texto: null,
        criadaEm: '2026-11-29T12:00:00.000Z',
      });
      await createPromiseB;
    });

    expect(result.current.isCreatingTag).toBe(false);
    expect(result.current.pendingTagId).toBeNull();
    expect(result.current.counts).toEqual({ tb: 1 });
  });

  it('clears previous data and loadError on rapid A -> B -> A switch without unmounting', async () => {
    const fetchA1 = deferred<StudentObservationsResponse>();
    const fetchB = deferred<StudentObservationsResponse>();
    const fetchA2 = deferred<StudentObservationsResponse>();

    vi.mocked(observationService.listTags).mockResolvedValue(mockTags);
    vi.mocked(observationService.listStudentObservations)
      .mockReturnValueOnce(fetchA1.promise)
      .mockReturnValueOnce(fetchB.promise)
      .mockReturnValueOnce(fetchA2.promise);

    const { result, rerender } = renderHook(
      ({ studentId }) => useStudentObservations('s1', studentId),
      {
        initialProps: { studentId: 'student-a' },
      },
    );

    await act(async () => {
      fetchA1.reject(new ApiError(500, ['Falha inicial de A']));
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.loadError?.message).toBe('Falha inicial de A'));

    rerender({ studentId: 'student-b' });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.loadError).toBeNull();

    // Switch back to A before B resolves: old loadError from A must NOT flash back.
    rerender({ studentId: 'student-a' });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.loadError).toBeNull();
    expect(result.current.observations).toEqual([]);

    // Delayed response from B must be discarded.
    await act(async () => {
      fetchB.resolve({
        observacoes: [
          {
            id: 'obs-b',
            marcacoes: [{ id: 't2', nome: 'Colaboração em Equipe' }],
            texto: null,
            criadaEm: '2026-11-29T11:00:00.000Z',
          },
        ],
        contagem: { t2: 1 },
      });
      await Promise.resolve();
    });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.observations).toEqual([]);

    await act(async () => {
      fetchA2.resolve({
        observacoes: [
          {
            id: 'obs-a2',
            marcacoes: [{ id: 't1', nome: 'Atraso' }],
            texto: null,
            criadaEm: '2026-11-29T12:00:00.000Z',
          },
        ],
        contagem: { t1: 1 },
      });
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.loadError).toBeNull();
    expect(result.current.observations.map((o) => o.id)).toEqual(['obs-a2']);
  });
});
