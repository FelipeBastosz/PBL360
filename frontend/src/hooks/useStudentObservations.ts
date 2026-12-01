import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { type ApiError, toApiError } from '@/services/apiError';
import {
  buildRecordedEntries,
  EMPTY_PENDING_TAG,
  fetchObservationsPayload,
  runCreateAndMarkTag,
  runDecrementTag,
  runIncrementTag,
  type ActionResult,
  type LoadedObservationState,
  type MutationCtx,
  type ScopedPendingTag,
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

function toLoadedState(
  key: string,
  payload: Awaited<ReturnType<typeof fetchObservationsPayload>>,
): LoadedObservationState {
  return {
    key,
    tags: payload.tags,
    observations: payload.obsData.observacoes,
    counts: payload.obsData.contagem,
    loadError: null,
  };
}

function toErrorState(key: string, err: unknown): LoadedObservationState {
  return { key, tags: [], observations: [], counts: {}, loadError: toApiError(err) };
}

function useScopedRequestKey(
  sessionId: string | null | undefined,
  studentId: string | null | undefined,
  includeCatalog: boolean,
  enabled: boolean,
) {
  const [reloadTick, setReloadTick] = useState(0);
  const baseKey =
    enabled && sessionId && studentId
      ? `${sessionId}:${studentId}:${includeCatalog ? '1' : '0'}:${reloadTick}`
      : null;
  const [activation, setActivation] = useState({ baseKey, seq: 0 });
  if (activation.baseKey !== baseKey) {
    setActivation({ baseKey, seq: activation.seq + 1 });
  }
  const requestKey = baseKey ? `${baseKey}#${activation.seq}` : null;
  const reload = useCallback(() => setReloadTick((tick) => tick + 1), []);
  return { requestKey, reload };
}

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
      .then((payload) => {
        if (active) setState(toLoadedState(requestKey, payload));
      })
      .catch((err: unknown) => {
        if (active) setState(toErrorState(requestKey, err));
      });
    return () => {
      active = false;
    };
  }, [requestKey, sessionId, studentId, includeCatalog]);

  return { state, setState };
}

function useObservationActions(ctx: MutationCtx) {
  const [creatingKey, setCreatingKey] = useState<string | null>(null);
  const incrementTag = useCallback((tagId: string) => runIncrementTag(ctx, tagId), [ctx]);
  const decrementTag = useCallback((tagId: string) => runDecrementTag(ctx, tagId), [ctx]);
  const createAndMarkTag = useCallback(
    (nome: string) => runCreateAndMarkTag(ctx, nome, setCreatingKey),
    [ctx],
  );
  const isCreatingTag = ctx.requestKey !== null && creatingKey === ctx.requestKey;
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

function useScopedActionError(
  requestKey: string | null,
  activeKeyRef: MutableRefObject<string | null>,
) {
  const [actionErr, setActionErr] = useState<{ key: string | null; error: ApiError | null }>({
    key: null,
    error: null,
  });
  const setScopedActionError = useCallback(
    (error: ApiError | null) => {
      if (activeKeyRef.current !== requestKey) return;
      setActionErr({ key: requestKey, error });
    },
    [activeKeyRef, requestKey],
  );
  const clearActionError = useCallback(() => setScopedActionError(null), [setScopedActionError]);
  const actionError = requestKey !== null && actionErr.key === requestKey ? actionErr.error : null;
  return { actionError, setScopedActionError, clearActionError };
}

export function useStudentObservations(
  sessionId: string | null | undefined,
  studentId: string | null | undefined,
  options: UseStudentObservationsOptions = {},
) {
  const { includeCatalog = true, enabled = true } = options;
  const { requestKey, reload } = useScopedRequestKey(sessionId, studentId, includeCatalog, enabled);
  const activeKeyRef = useRef<string | null>(requestKey);
  useEffect(() => {
    activeKeyRef.current = requestKey;
  }, [requestKey]);

  const { state, setState } = useObservationsLoader(
    requestKey,
    sessionId,
    studentId,
    includeCatalog,
  );
  const { actionError, setScopedActionError, clearActionError } = useScopedActionError(
    requestKey,
    activeKeyRef,
  );
  const [pendingTag, setPendingTag] = useState<ScopedPendingTag>(EMPTY_PENDING_TAG);
  const derived = useDerivedObservations(state, requestKey);
  const ctx = useMemo<MutationCtx>(
    () => ({
      requestKey,
      activeKeyRef,
      sessionId,
      studentId,
      observations: derived.observations,
      setState,
      setScopedActionError,
      setPendingTag,
    }),
    [requestKey, sessionId, studentId, derived.observations, setState, setScopedActionError],
  );
  const actions = useObservationActions(ctx);
  const pendingTagId =
    requestKey !== null && pendingTag.key === requestKey ? pendingTag.tagId : null;

  return { ...derived, ...actions, actionError, pendingTagId, reload, clearActionError };
}
