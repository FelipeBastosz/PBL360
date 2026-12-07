import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useCallback,
  useMemo,
} from 'react';
import { preferencesService } from '@/services/preferences.service';
import { preferencesStore } from '@/services/preferencesStore';
import type {
  ThemePreference,
  UpdateUserPreferencesPayload,
  UserPreferences,
} from '@/types/preferences';
import { isValidHexColor } from '@/utils/colorMath';
import { applyPreferencesToDom } from '@/utils/themeDom';
import {
  DEFAULT_SYSTEM_COLOR,
  MAX_FAVORITE_COLORS,
  normalizeHexColor,
  normalizeThemePreference,
  normalizeUserPreferences,
} from '@/utils/themePalette';
import {
  FAVORITE_COLORS_LIMIT_MESSAGE,
  PREFERENCES_SAVE_ERROR_MESSAGE,
} from './preferencesContext';

export type PreferencesSyncStateRef = MutableRefObject<{
  activeUserId: string | null;
  confirmed: UserPreferences;
  current: UserPreferences;
  mutationSeq: number;
}>;

export type PreferencesStateSetters = {
  setPreferences: Dispatch<SetStateAction<UserPreferences>>;
  setIsLoading: Dispatch<SetStateAction<boolean>>;
  setIsSaving: Dispatch<SetStateAction<boolean>>;
  setErrorMessage: Dispatch<SetStateAction<string | null>>;
};

export type PreferencesActionsParams = {
  userId: string | null;
  isSaving: boolean;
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

async function persistUpdate(params: {
  userId: string;
  payload: UpdateUserPreferencesPayload;
  optimistic: UserPreferences;
  stateRef: PreferencesSyncStateRef;
  setPreferences: Dispatch<SetStateAction<UserPreferences>>;
  setIsSaving: Dispatch<SetStateAction<boolean>>;
  setErrorMessage: Dispatch<SetStateAction<string | null>>;
}): Promise<boolean> {
  const { userId, payload, optimistic, stateRef, setPreferences, setIsSaving, setErrorMessage } =
    params;
  stateRef.current.mutationSeq += 1;
  const requestSeq = stateRef.current.mutationSeq;

  stateRef.current.current = optimistic;
  setPreferences(optimistic);
  preferencesStore.save(userId, optimistic);
  setErrorMessage(null);
  setIsSaving(true);
  applyPreferencesToDom(optimistic);

  try {
    const response = await preferencesService.updateMyPreferences(payload);
    if (stateRef.current.activeUserId !== userId || stateRef.current.mutationSeq !== requestSeq) {
      return false;
    }
    const saved = normalizeUserPreferences({
      ...response,
      coresFavoritas: response.coresFavoritas ?? optimistic.coresFavoritas,
    });
    applyConfirmedPreferences(userId, saved, stateRef, setPreferences);
    setIsSaving(false);
    return true;
  } catch {
    if (stateRef.current.activeUserId !== userId || stateRef.current.mutationSeq !== requestSeq) {
      return false;
    }
    const previous = stateRef.current.confirmed;
    applyConfirmedPreferences(userId, previous, stateRef, setPreferences);
    setErrorMessage(PREFERENCES_SAVE_ERROR_MESSAGE);
    setIsSaving(false);
    return false;
  }
}

function syncDomAndConfirm(stateRef: PreferencesSyncStateRef): true {
  applyPreferencesToDom(stateRef.current.current);
  return true;
}

function parseValidHex(hex: string): string | null {
  const normalized = hex.trim().toUpperCase();
  return isValidHexColor(normalized) ? normalized : null;
}

function useThemeAndColorActions(params: PreferencesActionsParams) {
  const { userId, isSaving, stateRef, setPreferences, setIsSaving, setErrorMessage } = params;

  const setTheme = useCallback(
    async (theme: ThemePreference) => {
      if (!userId) return false;
      const nextTheme = normalizeThemePreference(theme);
      if (stateRef.current.current.tema === nextTheme && !isSaving) {
        return syncDomAndConfirm(stateRef);
      }
      return persistUpdate({
        userId,
        payload: { tema: nextTheme },
        optimistic: { ...stateRef.current.current, tema: nextTheme },
        stateRef,
        setPreferences,
        setIsSaving,
        setErrorMessage,
      });
    },
    [userId, isSaving, stateRef, setPreferences, setIsSaving, setErrorMessage],
  );

  const setColor = useCallback(
    async (hex: string) => {
      if (!userId) return false;
      const nextColor = normalizeHexColor(hex);
      if (stateRef.current.current.cor === nextColor && !isSaving) {
        return syncDomAndConfirm(stateRef);
      }
      return persistUpdate({
        userId,
        payload: { cor: nextColor },
        optimistic: { ...stateRef.current.current, cor: nextColor },
        stateRef,
        setPreferences,
        setIsSaving,
        setErrorMessage,
      });
    },
    [userId, isSaving, stateRef, setPreferences, setIsSaving, setErrorMessage],
  );

  const resetColor = useCallback(() => setColor(DEFAULT_SYSTEM_COLOR), [setColor]);

  return { setTheme, setColor, resetColor };
}

function useFavoriteColorActions(params: Omit<PreferencesActionsParams, 'isSaving'>) {
  const { userId, stateRef, setPreferences, setIsSaving, setErrorMessage } = params;

  const persistFavorites = useCallback(
    (nextFavorites: string[]) => {
      if (!userId) return Promise.resolve(false);
      return persistUpdate({
        userId,
        payload: { coresFavoritas: nextFavorites },
        optimistic: { ...stateRef.current.current, coresFavoritas: nextFavorites },
        stateRef,
        setPreferences,
        setIsSaving,
        setErrorMessage,
      });
    },
    [userId, stateRef, setPreferences, setIsSaving, setErrorMessage],
  );

  const toggleFavoriteColor = useCallback(
    async (hex: string) => {
      if (!userId) return false;
      const normalized = parseValidHex(hex);
      if (!normalized) return false;
      const favorites = stateRef.current.current.coresFavoritas;
      const exists = favorites.includes(normalized);
      if (!exists && favorites.length >= MAX_FAVORITE_COLORS) {
        setErrorMessage(FAVORITE_COLORS_LIMIT_MESSAGE);
        return false;
      }
      const next = exists
        ? favorites.filter((color) => color !== normalized)
        : [...favorites, normalized];
      return persistFavorites(next);
    },
    [userId, stateRef, setErrorMessage, persistFavorites],
  );

  const removeFavoriteColor = useCallback(
    async (hex: string) => {
      if (!userId) return false;
      const normalized = parseValidHex(hex);
      if (!normalized) return false;
      const favorites = stateRef.current.current.coresFavoritas;
      if (!favorites.includes(normalized)) return true;
      return persistFavorites(favorites.filter((color) => color !== normalized));
    },
    [userId, stateRef, persistFavorites],
  );

  return { toggleFavoriteColor, removeFavoriteColor };
}

export function usePreferencesActions(params: PreferencesActionsParams) {
  const { setErrorMessage } = params;
  const { setTheme, setColor, resetColor } = useThemeAndColorActions(params);
  const { toggleFavoriteColor, removeFavoriteColor } = useFavoriteColorActions(params);
  const clearError = useCallback(() => setErrorMessage(null), [setErrorMessage]);

  return useMemo(
    () => ({
      setTheme,
      setColor,
      resetColor,
      toggleFavoriteColor,
      removeFavoriteColor,
      clearError,
    }),
    [setTheme, setColor, resetColor, toggleFavoriteColor, removeFavoriteColor, clearError],
  );
}
