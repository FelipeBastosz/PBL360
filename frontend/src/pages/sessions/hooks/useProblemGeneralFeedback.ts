import { useCallback, useEffect, useRef, useState } from 'react';
import { feedbackService } from '@/services/feedback.service';
import type { GeneralFeedbackResponse } from '@/types/feedback';

type GeneralFeedbackState = {
  scopeKey: string | null;
  feedback: GeneralFeedbackResponse | null;
  isLoading: boolean;
  error: string | null;
};

function resolveLoadError(err: unknown): string {
  return (
    (err as { message?: string })?.message || 'Não foi possível carregar o feedback geral da turma.'
  );
}

function useFetchGeneralFeedback(
  scopeKey: string | null,
  roomId: string,
  problemId: string,
  reloadCount: number,
  setState: (next: GeneralFeedbackState) => void,
) {
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!scopeKey) return;
    let active = true;
    const requestId = ++requestIdRef.current;

    feedbackService
      .getProblemFeedbacks(roomId, problemId)
      .then((response) => {
        if (!active || requestId !== requestIdRef.current) return;
        setState({ scopeKey, feedback: response.geral ?? null, error: null, isLoading: false });
      })
      .catch((err: unknown) => {
        if (!active || requestId !== requestIdRef.current) return;
        setState({ scopeKey, feedback: null, error: resolveLoadError(err), isLoading: false });
      });

    return () => {
      active = false;
    };
  }, [scopeKey, roomId, problemId, reloadCount, setState]);
}

export function useProblemGeneralFeedback(roomId: string, problemId: string, isProfessor: boolean) {
  const canLoad = isProfessor && Boolean(roomId && problemId);
  const scopeKey = canLoad ? `${roomId}:${problemId}` : null;
  const [reloadCount, setReloadCount] = useState(0);
  const [state, setState] = useState<GeneralFeedbackState>({
    scopeKey,
    feedback: null,
    isLoading: canLoad,
    error: null,
  });

  useFetchGeneralFeedback(scopeKey, roomId, problemId, reloadCount, setState);

  const setFeedback = useCallback(
    (next: GeneralFeedbackResponse | null) => {
      setState({ scopeKey, feedback: next, isLoading: false, error: null });
    },
    [scopeKey],
  );

  const reload = useCallback(() => {
    if (!scopeKey) return;
    setState((prev) => ({
      scopeKey,
      feedback: prev.scopeKey === scopeKey ? prev.feedback : null,
      isLoading: true,
      error: null,
    }));
    setReloadCount((count) => count + 1);
  }, [scopeKey]);

  const isCurrentScope = scopeKey !== null && state.scopeKey === scopeKey;
  return {
    feedback: isCurrentScope ? state.feedback : null,
    setFeedback,
    isLoading: isCurrentScope ? state.isLoading : canLoad,
    error: isCurrentScope ? state.error : null,
    reload,
  };
}
