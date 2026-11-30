import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, toApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import {
  buildRecordedEntries,
  fetchObservationsPayload,
  runDecrementTag,
  runIncrementTag,
  type ActionResult,
  type LoadedObservationState,
  type MutationCtx,
  type StudentObservationEntry,
} from './observationMutations';

export type { ActionResult, StudentObservationEntry };

export type UseStudentObservationsOptions = {
  includeCatalog?: boolean;
  enabled?: boolean;
};

const EMPTY_LOADED: LoadedObservationState = {
  key: null,
  tags: [],
  observations: [],
  counts: {},
  loadError: null,
};

function useObservationsLoader(
  requestKey: string | null,
  sessionId: string | null | undefined,
  studentId: string | null | undefined,
  includeCatalog: boolean,
) {
  const [state, setState] = useState<LoadedObservationState>(EMPTY_LOADED);

  useEffect(() => {
    if (!requestKey || !sessionId || !studentId) return;
    let active = true;
    fetchObservationsPayload(sessionId, studentId, includeCatalog)
      .then(({ tags, obsData }) => {
        if (active) {
          setState({
            key: requestKey,
            tags,
            observations: obsData.observacoes,
            counts: obsData.contagem,
            loadError: null,
          });
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setState({
            key: requestKey,
            tags: [],
            observations: [],
            counts: {},
            loadError: toApiError(err),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [requestKey, sessionId, studentId, includeCatalog]);

  return { state, setState };
}

function useObservationActions(ctx: MutationCtx) {
  const [isCreatingTag, setIsCreatingTag] = useState(false);

  const incrementTag = useCallback((tagId: string) => runIncrementTag(ctx, tagId), [ctx]);
  const decrementTag = useCallback((tagId: string) => runDecrementTag(ctx, tagId), [ctx]);

  const createAndMarkTag = useCallback(
    async (nome: string): Promise<ActionResult> => {
      const trimmed = nome.trim();
      if (!trimmed) {
        const error = new ApiError(400, ['O nome da marcação é obrigatório.']);
        ctx.setScopedActionError(error);
        return { ok: false, error };
      }
      ctx.setScopedActionError(null);
      setIsCreatingTag(true);
      try {
        const created = await observationService.createTag(trimmed);
        ctx.setState((prev) =>
          prev.key === ctx.requestKey ? { ...prev, tags: [...prev.tags, created] } : prev,
        );
        return await runIncrementTag(ctx, created.id);
      } catch (err: unknown) {
        const error = toApiError(err);
        ctx.setScopedActionError(error);
        return { ok: false, error };
      } finally {
        setIsCreatingTag(false);
      }
    },
    [ctx],
  );

  return { isCreatingTag, incrementTag, decrementTag, createAndMarkTag };
}

function useDerivedObservations(state: LoadedObservationState, requestKey: string | null) {
  const isCurrent = requestKey !== null && state.key === requestKey;
  return useMemo(() => {
    const tags = isCurrent ? state.tags : [];
    const observations = isCurrent ? state.observations : [];
    const counts = isCurrent ? state.counts : {};
    return {
      isLoading: requestKey !== null && !isCurrent,
      loadError: isCurrent ? state.loadError : null,
      observations,
      counts,
      tags: [...tags].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      recordedEntries: buildRecordedEntries(counts, observations, tags),
      totalCount: Object.values(counts).reduce((sum, count) => sum + (count > 0 ? count : 0), 0),
    };
  }, [isCurrent, requestKey, state]);
}

export function useStudentObservations(
  sessionId: string | null | undefined,
  studentId: string | null | undefined,
  options: UseStudentObservationsOptions = {},
) {
  const { includeCatalog = true, enabled = true } = options;
  const [reloadTick, setReloadTick] = useState(0);
  const requestKey =
    enabled && sessionId && studentId
      ? `${sessionId}:${studentId}:${includeCatalog ? '1' : '0'}:${reloadTick}`
      : null;
  const { state, setState } = useObservationsLoader(
    requestKey,
    sessionId,
    studentId,
    includeCatalog,
  );
  const [actionErr, setActionErr] = useState<{ key: string | null; error: ApiError | null }>({
    key: null,
    error: null,
  });
  const [pendingTagId, setPendingTagId] = useState<string | null>(null);
  const derived = useDerivedObservations(state, requestKey);
  const setScopedActionError = useCallback(
    (error: ApiError | null) => setActionErr({ key: requestKey, error }),
    [requestKey],
  );
  const ctx = useMemo<MutationCtx>(
    () => ({
      requestKey,
      sessionId,
      studentId,
      observations: derived.observations,
      setState,
      setScopedActionError,
      setPendingTagId,
    }),
    [requestKey, sessionId, studentId, derived.observations, setState, setScopedActionError],
  );
  const actions = useObservationActions(ctx);

  return {
    ...derived,
    ...actions,
    actionError: requestKey !== null && actionErr.key === requestKey ? actionErr.error : null,
    pendingTagId,
    reload: useCallback(() => setReloadTick((tick) => tick + 1), []),
    clearActionError: () => setScopedActionError(null),
  };
}
