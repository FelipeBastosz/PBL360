import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedbackService } from '@/services/feedback.service';
import type { ProblemFeedbacksResponse } from '@/types/feedback';
import { useProblemGeneralFeedback } from './useProblemGeneralFeedback';

vi.mock('@/services/feedback.service', () => ({
  feedbackService: {
    getProblemFeedbacks: vi.fn(),
  },
}));

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useProblemGeneralFeedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears previous problem feedback immediately when problemId changes and ignores late stale responses', async () => {
    const first = createDeferred<ProblemFeedbacksResponse>();
    const second = createDeferred<ProblemFeedbacksResponse>();

    vi.mocked(feedbackService.getProblemFeedbacks)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const { result, rerender } = renderHook(
      ({ roomId, problemId, isProfessor }) =>
        useProblemGeneralFeedback(roomId, problemId, isProfessor),
      { initialProps: { roomId: 'room-1', problemId: 'prob-1', isProfessor: true } },
    );

    expect(result.current.isLoading).toBe(true);
    expect(result.current.feedback).toBeNull();

    // Switch to prob-2 before prob-1 resolves
    rerender({ roomId: 'room-1', problemId: 'prob-2', isProfessor: true });

    expect(result.current.feedback).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);

    // Late response from prob-1 must not overwrite prob-2
    await act(async () => {
      first.resolve({
        geral: {
          id: 'fb-prob-1',
          escopo: 'PROBLEMA',
          texto: 'Parecer antigo do problema 1.',
          criadoEm: '2026-10-01T10:00:00Z',
          editadoEm: null,
        },
        alunos: [],
      });
      await Promise.resolve();
    });

    expect(result.current.feedback).toBeNull();
    expect(result.current.isLoading).toBe(true);

    // Resolving prob-2 updates state with prob-2's feedback
    await act(async () => {
      second.resolve({
        geral: {
          id: 'fb-prob-2',
          escopo: 'PROBLEMA',
          texto: 'Parecer do problema 2.',
          criadoEm: '2026-10-02T10:00:00Z',
          editadoEm: null,
        },
        alunos: [],
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.feedback?.id).toBe('fb-prob-2');
    expect(result.current.feedback?.texto).toBe('Parecer do problema 2.');
  });

  it('resets state immediately when user is not an authorized professor', async () => {
    vi.mocked(feedbackService.getProblemFeedbacks).mockResolvedValueOnce({
      geral: {
        id: 'fb-prob-1',
        escopo: 'PROBLEMA',
        texto: 'Parecer do problema 1.',
        criadoEm: '2026-10-01T10:00:00Z',
        editadoEm: null,
      },
      alunos: [],
    });

    const { result, rerender } = renderHook(
      ({ isProfessor }) => useProblemGeneralFeedback('room-1', 'prob-1', isProfessor),
      { initialProps: { isProfessor: true } },
    );

    await waitFor(() => {
      expect(result.current.feedback?.id).toBe('fb-prob-1');
    });

    rerender({ isProfessor: false });

    expect(result.current.feedback).toBeNull();
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });
});
