import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { preferencesService } from '@/services/preferences.service';
import { preferencesStore } from '@/services/preferencesStore';
import type { UpdateUserPreferencesPayload, UserPreferences } from '@/types/preferences';
import { applyPreferencesToDom } from '@/utils/themeDom';
import { normalizeUserPreferences } from '@/utils/themePalette';
import { PREFERENCES_SAVE_ERROR_MESSAGE } from './preferencesContext';

export type PreferencesSyncStateRef = MutableRefObject<{
  activeUserId: string | null;
  accountSeq: number;
  confirmed: UserPreferences;
  current: UserPreferences;
  mutationSeq: number;
  pendingCount: number;
  pendingQueue: Promise<void> | null;
}>;

export type PreferencesStateSetters = {
  setPreferences: Dispatch<SetStateAction<UserPreferences>>;
  setIsLoading: Dispatch<SetStateAction<boolean>>;
  setIsSaving: Dispatch<SetStateAction<boolean>>;
  setErrorMessage: Dispatch<SetStateAction<string | null>>;
};

export type PersistUpdateParams = {
  userId: string;
  payload: UpdateUserPreferencesPayload;
  optimistic: UserPreferences;
  stateRef: PreferencesSyncStateRef;
  setPreferences: Dispatch<SetStateAction<UserPreferences>>;
  setIsSaving: Dispatch<SetStateAction<boolean>>;
  setErrorMessage: Dispatch<SetStateAction<string | null>>;
};

export function applyConfirmedPreferences(
  userId: string,
  next: UserPreferences,
  stateRef: PreferencesSyncStateRef,
  setPreferences: Dispatch<SetStateAction<UserPreferences>>,
) {
  stateRef.current.confirmed = next;
  stateRef.current.current = next;
  setPreferences(next);
  preferencesStore.save(userId, next);
  applyPreferencesToDom(next);
}

function isActiveSession(
  stateRef: PreferencesSyncStateRef,
  userId: string,
  accountSeq: number,
): boolean {
  return stateRef.current.activeUserId === userId && stateRef.current.accountSeq === accountSeq;
}

function applyOptimisticPreferences(params: PersistUpdateParams) {
  const { userId, optimistic, stateRef, setPreferences, setIsSaving, setErrorMessage } = params;
  stateRef.current.current = optimistic;
  setPreferences(optimistic);
  preferencesStore.save(userId, optimistic);
  setErrorMessage(null);
  setIsSaving(true);
  applyPreferencesToDom(optimistic);
}

function finishQueuedMutation(
  stateRef: PreferencesSyncStateRef,
  userId: string,
  accountSeq: number,
  setIsSaving: Dispatch<SetStateAction<boolean>>,
) {
  if (!isActiveSession(stateRef, userId, accountSeq)) return;
  stateRef.current.pendingCount = Math.max(0, stateRef.current.pendingCount - 1);
  if (stateRef.current.pendingCount === 0) {
    stateRef.current.pendingQueue = null;
    setIsSaving(false);
  }
}

async function runSerializedMutation(
  params: PersistUpdateParams,
  accountSeq: number,
  requestSeq: number,
  previousQueue: Promise<void> | null,
): Promise<boolean> {
  const { userId, payload, optimistic, stateRef, setPreferences, setIsSaving, setErrorMessage } =
    params;
  if (previousQueue) await previousQueue;
  if (!isActiveSession(stateRef, userId, accountSeq)) return false;

  try {
    const response = await preferencesService.updateMyPreferences(payload);
    if (!isActiveSession(stateRef, userId, accountSeq)) return false;
    const saved = normalizeUserPreferences({
      ...response,
      coresFavoritas: response.coresFavoritas ?? optimistic.coresFavoritas,
    });
    // Advance confirmed state in queue order; only sync UI when this is the latest mutation.
    stateRef.current.confirmed = saved;
    if (stateRef.current.mutationSeq === requestSeq) {
      applyConfirmedPreferences(userId, saved, stateRef, setPreferences);
    }
    return true;
  } catch {
    if (!isActiveSession(stateRef, userId, accountSeq)) return false;
    if (stateRef.current.mutationSeq === requestSeq) {
      applyConfirmedPreferences(userId, stateRef.current.confirmed, stateRef, setPreferences);
      setErrorMessage(PREFERENCES_SAVE_ERROR_MESSAGE);
    }
    return false;
  } finally {
    finishQueuedMutation(stateRef, userId, accountSeq, setIsSaving);
  }
}

export function persistPreferencesUpdate(params: PersistUpdateParams): Promise<boolean> {
  const { userId, stateRef } = params;
  if (stateRef.current.activeUserId !== userId) return Promise.resolve(false);

  const accountSeq = stateRef.current.accountSeq;
  stateRef.current.mutationSeq += 1;
  const requestSeq = stateRef.current.mutationSeq;
  const previousQueue = stateRef.current.pendingQueue;
  stateRef.current.pendingCount += 1;

  applyOptimisticPreferences(params);

  const task = runSerializedMutation(params, accountSeq, requestSeq, previousQueue);
  stateRef.current.pendingQueue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}
