import { StrictMode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { sessionService } from '@/services/session.service';
import type { RollCall, RollCallStudent } from '@/types/session';
import { seatStudent } from '@/utils/rollCallBoard';
import { useRollCall } from './useRollCall';

vi.mock('@/services/session.service');

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const student = (
  alunoId: string,
  nome: string,
  extra: Partial<RollCallStudent> = {},
): RollCallStudent => ({
  alunoId,
  nome,
  iniciais: nome
    .split(' ')
    .map((part) => part[0])
    .join(''),
  lugar: null,
  status: null,
  justificativa: null,
  ...extra,
});

function makeRollCall(sessaoId: string, alunos: RollCallStudent[]): RollCall {
  return {
    sessaoId,
    origem: 'VAZIA',
    sessaoReferencia: null,
    registradaEm: null,
    lugares: alunos.length,
    alunos,
    totais: {
      presentes: 0,
      atrasados: 0,
      justificados: 0,
      ausentes: 0,
      semRegistro: alunos.length,
    },
  };
}

describe('useRollCall', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('restores a stored draft under React StrictMode remount without losing it', async () => {
    const ana = student('ana', 'Ana Souza');
    const bruno = student('bruno', 'Bruno Martins');
    const initial = makeRollCall('s1', [ana, bruno]);
    const draft = seatStudent({ seats: 2, students: [ana, bruno] }, 'ana', 1);
    sessionStorage.setItem('roll_call_draft_s1', JSON.stringify(draft));

    const firstCall = deferred<RollCall>();
    const secondCall = deferred<RollCall>();
    vi.mocked(sessionService.getRollCall)
      .mockReturnValueOnce(firstCall.promise)
      .mockReturnValueOnce(secondCall.promise);

    const { result } = renderHook(() => useRollCall('s1'), { wrapper: StrictMode });

    await act(async () => {
      firstCall.resolve(initial);
      await Promise.resolve();
    });

    // StrictMode's cancelled first effect must not consume the draft or clear the loading state.
    expect(sessionStorage.getItem('roll_call_draft_s1')).not.toBeNull();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.board).toBeNull();

    await act(async () => {
      secondCall.resolve(initial);
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.board).not.toBeNull());
    expect(result.current.board?.students[0]).toMatchObject({
      alunoId: 'ana',
      lugar: 1,
      status: 'PRESENTE',
    });
    expect(result.current.isDirty).toBe(true);
    expect(sessionStorage.getItem('roll_call_draft_s1')).toBeNull();
  });

  it('safely discards corrupted JSON and mismatched student drafts from sessionStorage', async () => {
    const ana = student('ana', 'Ana Souza');
    const initial = makeRollCall('s1', [ana]);

    sessionStorage.setItem('roll_call_draft_s1', '{invalid-json');
    vi.mocked(sessionService.getRollCall).mockResolvedValue(initial);

    const first = renderHook(() => useRollCall('s1'));
    await waitFor(() => expect(first.result.current.board).not.toBeNull());
    expect(first.result.current.board?.students[0]?.lugar).toBeNull();
    expect(first.result.current.isDirty).toBe(false);
    expect(sessionStorage.getItem('roll_call_draft_s1')).toBeNull();
    first.unmount();

    const wrongStudentDraft = {
      seats: 1,
      students: [student('other-student', 'Outro Aluno', { lugar: 1, status: 'PRESENTE' })],
    };
    sessionStorage.setItem('roll_call_draft_s1', JSON.stringify(wrongStudentDraft));

    const second = renderHook(() => useRollCall('s1'));
    await waitFor(() => expect(second.result.current.board).not.toBeNull());
    expect(second.result.current.board?.students).toEqual([ana]);
    expect(second.result.current.isDirty).toBe(false);
  });

  it('ignores a delayed response from a previous sessionId after switching sessions', async () => {
    const s1Call = deferred<RollCall>();
    const s2Call = deferred<RollCall>();
    const s1Data = makeRollCall('s1', [student('ana', 'Ana Souza')]);
    const s2Data = makeRollCall('s2', [student('bruno', 'Bruno Martins')]);
    const s1Draft = {
      seats: 1,
      students: [student('ana', 'Ana Souza', { lugar: 1, status: 'PRESENTE' })],
    };
    sessionStorage.setItem('roll_call_draft_s1', JSON.stringify(s1Draft));

    vi.mocked(sessionService.getRollCall)
      .mockReturnValueOnce(s1Call.promise)
      .mockReturnValueOnce(s2Call.promise);

    const { result, rerender } = renderHook(({ id }) => useRollCall(id), {
      initialProps: { id: 's1' },
    });

    rerender({ id: 's2' });

    await act(async () => {
      s2Call.resolve(s2Data);
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.rollCall?.sessaoId).toBe('s2'));

    await act(async () => {
      s1Call.resolve(s1Data);
      await Promise.resolve();
    });

    expect(result.current.rollCall?.sessaoId).toBe('s2');
    expect(result.current.board?.students.map((s) => s.alunoId)).toEqual(['bruno']);
    expect(sessionStorage.getItem('roll_call_draft_s1')).not.toBeNull();
  });

  it('ignores a delayed rejection from a previous sessionId without overwriting the current session', async () => {
    const s1Call = deferred<RollCall>();
    const s2Call = deferred<RollCall>();
    const s2Data = makeRollCall('s2', [student('bruno', 'Bruno Martins')]);

    vi.mocked(sessionService.getRollCall)
      .mockReturnValueOnce(s1Call.promise)
      .mockReturnValueOnce(s2Call.promise);

    const { result, rerender } = renderHook(({ id }) => useRollCall(id), {
      initialProps: { id: 's1' },
    });

    rerender({ id: 's2' });

    await act(async () => {
      s2Call.resolve(s2Data);
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.rollCall?.sessaoId).toBe('s2'));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();

    await act(async () => {
      s1Call.reject(new ApiError(500, ['Erro na sessão anterior.']));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.rollCall?.sessaoId).toBe('s2');
    expect(result.current.board?.students.map((s) => s.alunoId)).toEqual(['bruno']);
  });

  it('keeps isLoading true when a cancelled previous session resolves before the active session', async () => {
    const s1Call = deferred<RollCall>();
    const s2Call = deferred<RollCall>();
    const s1Data = makeRollCall('s1', [student('ana', 'Ana Souza')]);
    const s2Data = makeRollCall('s2', [student('bruno', 'Bruno Martins')]);

    vi.mocked(sessionService.getRollCall)
      .mockReturnValueOnce(s1Call.promise)
      .mockReturnValueOnce(s2Call.promise);

    const { result, rerender } = renderHook(({ id }) => useRollCall(id), {
      initialProps: { id: 's1' },
    });

    rerender({ id: 's2' });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.board).toBeNull();

    await act(async () => {
      s1Call.resolve(s1Data);
      await Promise.resolve();
    });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.board).toBeNull();
    expect(result.current.error).toBeNull();

    await act(async () => {
      s2Call.resolve(s2Data);
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.rollCall?.sessaoId).toBe('s2');
    expect(result.current.board?.students.map((s) => s.alunoId)).toEqual(['bruno']);
  });

  it('ignores a stale rejection while the active session is still loading and reports active errors', async () => {
    const s1Call = deferred<RollCall>();
    const s2Call = deferred<RollCall>();

    vi.mocked(sessionService.getRollCall)
      .mockReturnValueOnce(s1Call.promise)
      .mockReturnValueOnce(s2Call.promise);

    const { result, rerender } = renderHook(({ id }) => useRollCall(id), {
      initialProps: { id: 's1' },
    });

    rerender({ id: 's2' });

    await act(async () => {
      s1Call.reject(new ApiError(500, ['Erro na sessão anterior.']));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.board).toBeNull();

    await act(async () => {
      s2Call.reject(new ApiError(500, ['Falha ao carregar chamada.']));
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error?.message).toBe('Falha ao carregar chamada.');
    expect(result.current.board).toBeNull();
  });
});
