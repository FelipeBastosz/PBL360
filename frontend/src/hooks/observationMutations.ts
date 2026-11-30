import type { Dispatch, SetStateAction } from 'react';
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

export type MutationCtx = {
  requestKey: string | null;
  sessionId: string | null | undefined;
  studentId: string | null | undefined;
  observations: ObservationItem[];
  setState: Dispatch<SetStateAction<LoadedObservationState>>;
  setScopedActionError: (error: ApiError | null) => void;
  setPendingTagId: Dispatch<SetStateAction<string | null>>;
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

export async function runIncrementTag(ctx: MutationCtx, tagId: string): Promise<ActionResult> {
  const { requestKey, sessionId, studentId, setState, setScopedActionError, setPendingTagId } = ctx;
  if (!sessionId || !studentId || !requestKey) {
    return { ok: false, error: new ApiError(0, ['Sessão ou aluno inválido.']) };
  }
  setScopedActionError(null);
  setPendingTagId(tagId);
  setState((prev) =>
    prev.key === requestKey ? { ...prev, counts: adjustTagCounts(prev.counts, [tagId], 1) } : prev,
  );
  try {
    const created = await observationService.registerObservation(sessionId, studentId, {
      marcacaoIds: [tagId],
    });
    setState((prev) =>
      prev.key === requestKey ? { ...prev, observations: [created, ...prev.observations] } : prev,
    );
    return { ok: true };
  } catch (err: unknown) {
    const error = toApiError(err);
    setState((prev) =>
      prev.key === requestKey
        ? { ...prev, counts: adjustTagCounts(prev.counts, [tagId], -1) }
        : prev,
    );
    setScopedActionError(error);
    return { ok: false, error };
  } finally {
    setPendingTagId(null);
  }
}

export async function runDecrementTag(ctx: MutationCtx, tagId: string): Promise<ActionResult> {
  const { requestKey, observations, setState, setScopedActionError, setPendingTagId } = ctx;
  const targetIndex = observations.findIndex((o) => o.marcacoes.some((m) => m.id === tagId));
  const target = targetIndex >= 0 ? observations[targetIndex] : undefined;
  if (!requestKey || !target) {
    const error = new ApiError(0, ['Nenhuma marcação encontrada para remover.']);
    setScopedActionError(error);
    return { ok: false, error };
  }
  const affectedIds = target.marcacoes.map((m) => m.id);
  setScopedActionError(null);
  setPendingTagId(tagId);
  setState((prev) =>
    prev.key === requestKey
      ? {
          ...prev,
          counts: adjustTagCounts(prev.counts, affectedIds, -1),
          observations: prev.observations.filter((o) => o.id !== target.id),
        }
      : prev,
  );
  try {
    await observationService.undoObservation(target.id);
    return { ok: true };
  } catch (err: unknown) {
    const error = toApiError(err);
    setState((prev) =>
      prev.key === requestKey
        ? {
            ...prev,
            counts: adjustTagCounts(prev.counts, affectedIds, 1),
            observations: insertAt(prev.observations, target, targetIndex),
          }
        : prev,
    );
    setScopedActionError(error);
    return { ok: false, error };
  } finally {
    setPendingTagId(null);
  }
}
