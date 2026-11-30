import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { ApiError, toApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import type { BehaviorTag, ObservationItem } from '@/types/observation';

export type StudentObservationEntry = {
  id: string;
  nome: string;
  count: number;
  canIncrement: boolean;
};

export type ActionResult = { ok: true } | { ok: false; error: ApiError };

export type LoadedObservationState = {
  key: string | null;
  tags: BehaviorTag[];
  observations: ObservationItem[];
  counts: Record<string, number>;
  loadError: ApiError | null;
};

export type ScopedPendingTag = {
  key: string | null;
  tagId: string | null;
};

export const EMPTY_PENDING_TAG: ScopedPendingTag = { key: null, tagId: null };

export type MutationCtx = {
  requestKey: string | null;
  activeKeyRef: MutableRefObject<string | null>;
  sessionId: string | null | undefined;
  studentId: string | null | undefined;
  observations: ObservationItem[];
  setState: Dispatch<SetStateAction<LoadedObservationState>>;
  setScopedActionError: (error: ApiError | null) => void;
  setPendingTag: Dispatch<SetStateAction<ScopedPendingTag>>;
};

export function adjustTagCounts(
  counts: Record<string, number>,
  tagIds: string[],
  delta: 1 | -1,
): Record<string, number> {
  const next = { ...counts };
  for (const tagId of tagIds) {
    const updated = (next[tagId] ?? 0) + delta;
    if (updated <= 0) delete next[tagId];
    else next[tagId] = updated;
  }
  return next;
}

export function insertAt(
  list: ObservationItem[],
  item: ObservationItem,
  index: number,
): ObservationItem[] {
  if (list.some((existing) => existing.id === item.id)) return list;
  const copy = [...list];
  copy.splice(Math.min(index, copy.length), 0, item);
  return copy;
}

export function buildRecordedEntries(
  counts: Record<string, number>,
  observations: ObservationItem[],
  tags: BehaviorTag[],
): StudentObservationEntry[] {
  const namesById = new Map<string, string>();
  for (const obs of observations) {
    for (const tag of obs.marcacoes) namesById.set(tag.id, tag.nome);
  }
  const activeTagIds = new Set<string>();
  for (const tag of tags) {
    namesById.set(tag.id, tag.nome);
    activeTagIds.add(tag.id);
  }
  return Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({
      id,
      nome: namesById.get(id) ?? 'Marcação',
      count,
      canIncrement: activeTagIds.has(id),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function fetchObservationsPayload(
  sessionId: string,
  studentId: string,
  includeCatalog: boolean,
) {
  if (!includeCatalog) {
    const obsData = await observationService.listStudentObservations(sessionId, studentId);
    return { tags: [] as BehaviorTag[], obsData };
  }
  const [tags, obsData] = await Promise.all([
    observationService.listTags(),
    observationService.listStudentObservations(sessionId, studentId),
  ]);
  return { tags, obsData };
}

function startPendingTag(ctx: MutationCtx, requestKey: string, tagId: string) {
  if (ctx.activeKeyRef.current === requestKey) {
    ctx.setPendingTag({ key: requestKey, tagId });
  }
}

function clearPendingTag(ctx: MutationCtx, requestKey: string, tagId: string) {
  ctx.setPendingTag((prev) =>
    prev.key === requestKey && prev.tagId === tagId ? EMPTY_PENDING_TAG : prev,
  );
}

function updateIfCurrentKey(
  ctx: MutationCtx,
  requestKey: string,
  updater: (prev: LoadedObservationState) => LoadedObservationState,
) {
  ctx.setState((prev) => (prev.key === requestKey ? updater(prev) : prev));
}

export async function runIncrementTag(ctx: MutationCtx, tagId: string): Promise<ActionResult> {
  const { requestKey, sessionId, studentId, setScopedActionError } = ctx;
  if (!sessionId || !studentId || !requestKey) {
    return { ok: false, error: new ApiError(0, ['Sessão ou aluno inválido.']) };
  }
  setScopedActionError(null);
  startPendingTag(ctx, requestKey, tagId);
  updateIfCurrentKey(ctx, requestKey, (prev) => ({
    ...prev,
    counts: adjustTagCounts(prev.counts, [tagId], 1),
  }));
  try {
    const created = await observationService.registerObservation(sessionId, studentId, {
      marcacaoIds: [tagId],
    });
    updateIfCurrentKey(ctx, requestKey, (prev) => ({
      ...prev,
      observations: [created, ...prev.observations],
    }));
    return { ok: true };
  } catch (err: unknown) {
    const error = toApiError(err);
    updateIfCurrentKey(ctx, requestKey, (prev) => ({
      ...prev,
      counts: adjustTagCounts(prev.counts, [tagId], -1),
    }));
    setScopedActionError(error);
    return { ok: false, error };
  } finally {
    clearPendingTag(ctx, requestKey, tagId);
  }
}

function findDecrementTarget(observations: ObservationItem[], tagId: string) {
  const targetIndex = observations.findIndex((o) => o.marcacoes.some((m) => m.id === tagId));
  const target = targetIndex >= 0 ? observations[targetIndex] : undefined;
  return target ? { target, targetIndex, affectedIds: target.marcacoes.map((m) => m.id) } : null;
}

export async function runDecrementTag(ctx: MutationCtx, tagId: string): Promise<ActionResult> {
  const found = ctx.requestKey ? findDecrementTarget(ctx.observations, tagId) : null;
  if (!ctx.requestKey || !found) {
    const error = new ApiError(0, ['Nenhuma marcação encontrada para remover.']);
    ctx.setScopedActionError(error);
    return { ok: false, error };
  }
  const { requestKey } = ctx;
  const { target, targetIndex, affectedIds } = found;
  ctx.setScopedActionError(null);
  startPendingTag(ctx, requestKey, tagId);
  updateIfCurrentKey(ctx, requestKey, (prev) => ({
    ...prev,
    counts: adjustTagCounts(prev.counts, affectedIds, -1),
    observations: prev.observations.filter((o) => o.id !== target.id),
  }));
  try {
    await observationService.undoObservation(target.id);
    return { ok: true };
  } catch (err: unknown) {
    const error = toApiError(err);
    updateIfCurrentKey(ctx, requestKey, (prev) => ({
      ...prev,
      counts: adjustTagCounts(prev.counts, affectedIds, 1),
      observations: insertAt(prev.observations, target, targetIndex),
    }));
    ctx.setScopedActionError(error);
    return { ok: false, error };
  } finally {
    clearPendingTag(ctx, requestKey, tagId);
  }
}

export async function runCreateAndMarkTag(
  ctx: MutationCtx,
  nome: string,
  setCreatingKey: Dispatch<SetStateAction<string | null>>,
): Promise<ActionResult> {
  const trimmed = nome.trim();
  const { requestKey } = ctx;
  if (!trimmed || !requestKey) {
    const error = new ApiError(400, ['O nome da marcação é obrigatório.']);
    ctx.setScopedActionError(error);
    return { ok: false, error };
  }
  ctx.setScopedActionError(null);
  if (ctx.activeKeyRef.current === requestKey) setCreatingKey(requestKey);
  try {
    const created = await observationService.createTag(trimmed);
    updateIfCurrentKey(ctx, requestKey, (prev) => ({ ...prev, tags: [...prev.tags, created] }));
    return await runIncrementTag(ctx, created.id);
  } catch (err: unknown) {
    const error = toApiError(err);
    ctx.setScopedActionError(error);
    return { ok: false, error };
  } finally {
    setCreatingKey((prev) => (prev === requestKey ? null : prev));
  }
}
