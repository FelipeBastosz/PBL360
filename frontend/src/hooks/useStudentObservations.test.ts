import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import { useStudentObservations } from './useStudentObservations';

vi.mock('@/services/observation.service');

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
});
