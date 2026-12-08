import { type Dispatch, type SetStateAction, useCallback, useMemo } from 'react';
import type { ThemePreference, UserPreferences } from '@/types/preferences';
import { isValidHexColor } from '@/utils/colorMath';
import { applyPreferencesToDom } from '@/utils/themeDom';
import {
  DEFAULT_SYSTEM_COLOR,
  MAX_FAVORITE_COLORS,
  normalizeHexColor,
  normalizeThemePreference,
} from '@/utils/themePalette';
import { FAVORITE_COLORS_LIMIT_MESSAGE } from './preferencesContext';
import {
  applyConfirmedPreferences,
  persistPreferencesUpdate,
  type PreferencesStateSetters,
  type PreferencesSyncStateRef,
} from './preferencesMutationQueue';

export { applyConfirmedPreferences, type PreferencesStateSetters, type PreferencesSyncStateRef };

export type PreferencesActionsParams = {
  userId: string | null;
  stateRef: PreferencesSyncStateRef;
  setPreferences: Dispatch<SetStateAction<UserPreferences>>;
  setIsSaving: Dispatch<SetStateAction<boolean>>;
  setErrorMessage: Dispatch<SetStateAction<string | null>>;
};

function syncDomAndConfirm(stateRef: PreferencesSyncStateRef): true {
  applyPreferencesToDom(stateRef.current.current);
  return true;
}

function parseValidHex(hex: string): string | null {
  const normalized = hex.trim().toUpperCase();
  return isValidHexColor(normalized) ? normalized : null;
}

function useThemeAndColorActions(params: PreferencesActionsParams) {
  const { userId, stateRef, setPreferences, setIsSaving, setErrorMessage } = params;

  const setTheme = useCallback(
    async (theme: ThemePreference) => {
      if (!userId) return false;
      const nextTheme = normalizeThemePreference(theme);
      if (stateRef.current.current.tema === nextTheme && stateRef.current.pendingCount === 0) {
        return syncDomAndConfirm(stateRef);
      }
      return persistPreferencesUpdate({
        userId,
        payload: { tema: nextTheme },
        optimistic: { ...stateRef.current.current, tema: nextTheme },
        stateRef,
        setPreferences,
        setIsSaving,
        setErrorMessage,
      });
    },
    [userId, stateRef, setPreferences, setIsSaving, setErrorMessage],
  );

  const setColor = useCallback(
    async (hex: string) => {
      if (!userId) return false;
      const nextColor = normalizeHexColor(hex);
      if (stateRef.current.current.cor === nextColor && stateRef.current.pendingCount === 0) {
        return syncDomAndConfirm(stateRef);
      }
      return persistPreferencesUpdate({
        userId,
        payload: { cor: nextColor },
        optimistic: { ...stateRef.current.current, cor: nextColor },
        stateRef,
        setPreferences,
        setIsSaving,
        setErrorMessage,
      });
    },
    [userId, stateRef, setPreferences, setIsSaving, setErrorMessage],
  );

  const resetColor = useCallback(() => setColor(DEFAULT_SYSTEM_COLOR), [setColor]);

  return { setTheme, setColor, resetColor };
}

function useFavoriteColorActions(params: PreferencesActionsParams) {
  const { userId, stateRef, setPreferences, setIsSaving, setErrorMessage } = params;

  const persistFavorites = useCallback(
    (nextFavorites: string[]) => {
      if (!userId) return Promise.resolve(false);
      return persistPreferencesUpdate({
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
