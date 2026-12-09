import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { preferencesService } from '@/services/preferences.service';
import { preferencesStore } from '@/services/preferencesStore';
import type { UserPreferences } from '@/types/preferences';
import { applyPreferencesToDom, resetPreferencesDom } from '@/utils/themeDom';
import { DEFAULT_USER_PREFERENCES, normalizeUserPreferences } from '@/utils/themePalette';
import { PreferencesContext } from './preferencesContext';
import {
  applyConfirmedPreferences,
  type PreferencesStateSetters,
  type PreferencesSyncStateRef,
  usePreferencesActions,
} from './usePreferencesActions';

function readInitialPreferences(userId: string | null): UserPreferences {
  if (!userId) return DEFAULT_USER_PREFERENCES;
  return preferencesStore.read(userId) ?? DEFAULT_USER_PREFERENCES;
}

function resetAccountState(stateRef: PreferencesSyncStateRef, setters: PreferencesStateSetters) {
  preferencesStore.clear();
  stateRef.current.confirmed = DEFAULT_USER_PREFERENCES;
  stateRef.current.current = DEFAULT_USER_PREFERENCES;
  setters.setPreferences(DEFAULT_USER_PREFERENCES);
  setters.setIsLoading(false);
  resetPreferencesDom();
}

function useSyncAccountPreferences(
  userId: string | null,
  stateRef: PreferencesSyncStateRef,
  setters: PreferencesStateSetters,
) {
  const { setPreferences, setIsLoading, setIsSaving, setErrorMessage } = setters;

  useEffect(() => {
    stateRef.current.activeUserId = userId;
    stateRef.current.accountSeq += 1;
    stateRef.current.mutationSeq += 1;
    stateRef.current.pendingCount = 0;
    stateRef.current.pendingQueue = null;
    const startSeq = stateRef.current.mutationSeq;
    setErrorMessage(null);
    setIsSaving(false);

    if (!userId) {
      resetAccountState(stateRef, { setPreferences, setIsLoading, setIsSaving, setErrorMessage });
      return;
    }

    const initial = readInitialPreferences(userId);
    stateRef.current.confirmed = initial;
    stateRef.current.current = initial;
    setPreferences(initial);
    applyPreferencesToDom(initial);
    setIsLoading(true);

    let cancelled = false;
    void preferencesService
      .getMyPreferences()
      .then((fetched) => {
        if (cancelled || stateRef.current.activeUserId !== userId) return;
        if (stateRef.current.mutationSeq !== startSeq) return;
        const normalized = normalizeUserPreferences(fetched);
        applyConfirmedPreferences(userId, normalized, stateRef, setPreferences);
      })
      .catch(() => {
        // Keep the user-bound cache or defaults if the initial fetch fails.
      })
      .finally(() => {
        if (!cancelled && stateRef.current.activeUserId === userId) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, stateRef, setPreferences, setIsLoading, setIsSaving, setErrorMessage]);
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    readInitialPreferences(userId),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const stateRef = useRef({
    activeUserId: userId,
    accountSeq: 0,
    confirmed: preferences,
    current: preferences,
    mutationSeq: 0,
    pendingCount: 0,
    pendingQueue: null as Promise<void> | null,
  });

  useSyncAccountPreferences(userId, stateRef, {
    setPreferences,
    setIsLoading,
    setIsSaving,
    setErrorMessage,
  });

  const actions = usePreferencesActions({
    userId,
    stateRef,
    setPreferences,
    setIsSaving,
    setErrorMessage,
  });

  const value = useMemo(
    () => ({ preferences, isLoading, isSaving, errorMessage, ...actions }),
    [preferences, isLoading, isSaving, errorMessage, actions],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
