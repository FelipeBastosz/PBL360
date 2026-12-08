import { useCallback, useEffect, useRef, useState } from 'react';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import type { ThemePreference } from '@/types/preferences';
import { applyPreferencesToDom } from '@/utils/themeDom';
import { DEFAULT_SYSTEM_COLOR, MAX_FAVORITE_COLORS, normalizeHexColor } from '@/utils/themePalette';

function useColorPreviewSync(preferences: { tema: ThemePreference; cor: string }) {
  const isPreviewingRef = useRef(false);
  const preferencesRef = useRef(preferences);

  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  useEffect(() => {
    return () => {
      if (isPreviewingRef.current) {
        isPreviewingRef.current = false;
        applyPreferencesToDom(preferencesRef.current);
      }
    };
  }, []);

  const previewColor = useCallback((hex: string) => {
    isPreviewingRef.current = true;
    applyPreferencesToDom({ tema: preferencesRef.current.tema, cor: hex });
  }, []);

  const clearPreview = useCallback((restoreDom = false) => {
    if (!isPreviewingRef.current) return;
    isPreviewingRef.current = false;
    if (restoreDom) applyPreferencesToDom(preferencesRef.current);
  }, []);

  const cancelPreview = useCallback(() => clearPreview(true), [clearPreview]);

  return { previewColor, cancelPreview, clearPreview };
}

function useFavoriteHandlers(
  favorites: readonly string[],
  currentHex: string,
  toggleFavoriteColor: (hex: string) => Promise<boolean>,
  removeFavoriteColor: (hex: string) => Promise<boolean>,
) {
  const [limitNoticeRequested, setLimitNoticeRequested] = useState(false);
  const isAtFavoriteLimit = favorites.length >= MAX_FAVORITE_COLORS;
  const isCurrentFavorite = favorites.includes(normalizeHexColor(currentHex));

  const clearLimitIfFavorite = (hex: string) => {
    if (favorites.includes(hex)) setLimitNoticeRequested(false);
  };

  const handleToggleFavorite = (hex: string) => {
    const normalized = normalizeHexColor(hex);
    if (!favorites.includes(normalized) && isAtFavoriteLimit) {
      setLimitNoticeRequested(true);
      return;
    }
    setLimitNoticeRequested(false);
    void toggleFavoriteColor(normalized);
  };

  const handleRemoveFavorite = (hex: string) => {
    setLimitNoticeRequested(false);
    void removeFavoriteColor(hex);
  };

  return {
    showLimitNotice: limitNoticeRequested && isAtFavoriteLimit && !isCurrentFavorite,
    clearLimitIfFavorite,
    handleToggleFavorite,
    handleRemoveFavorite,
  };
}

export function useAppearanceSection() {
  const prefs = useUserPreferences();
  const { preferences } = prefs;
  const { previewColor, cancelPreview, clearPreview } = useColorPreviewSync(preferences);
  const { showLimitNotice, clearLimitIfFavorite, handleToggleFavorite, handleRemoveFavorite } =
    useFavoriteHandlers(
      preferences.coresFavoritas,
      preferences.cor,
      prefs.toggleFavoriteColor,
      prefs.removeFavoriteColor,
    );
  const isDefaultColor = preferences.cor === DEFAULT_SYSTEM_COLOR;

  const handleSelectTheme = (next: ThemePreference) => {
    clearPreview(next === preferences.tema);
    void prefs.setTheme(next);
  };

  const handleCommitColor = (hex: string) => {
    const normalized = normalizeHexColor(hex);
    clearLimitIfFavorite(normalized);
    clearPreview(normalized === preferences.cor);
    void prefs.setColor(hex);
  };

  const handleResetColor = () => {
    clearLimitIfFavorite(DEFAULT_SYSTEM_COLOR);
    clearPreview(isDefaultColor);
    void prefs.resetColor();
  };

  return {
    preferences,
    isSaving: prefs.isSaving,
    errorMessage: prefs.errorMessage,
    isDefaultColor,
    showLimitNotice,
    previewColor,
    cancelPreview,
    handleSelectTheme,
    handleCommitColor,
    handleResetColor,
    handleToggleFavorite,
    handleRemoveFavorite,
  };
}
