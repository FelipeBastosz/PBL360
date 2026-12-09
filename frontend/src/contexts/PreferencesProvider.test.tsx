import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/contexts/authContext';
import { PreferencesProvider } from '@/contexts/PreferencesProvider';
import {
  FAVORITE_COLORS_LIMIT_MESSAGE,
  PREFERENCES_SAVE_ERROR_MESSAGE,
} from '@/contexts/preferencesContext';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { preferencesService } from '@/services/preferences.service';
import { preferencesStore } from '@/services/preferencesStore';
import { studentUser, tutorUser } from '@/testing/renderApp';
import type { UserResponse } from '@/types/auth';
import type { UserPreferences } from '@/types/preferences';
import { applyPreferencesToDom, resetPreferencesDom } from '@/utils/themeDom';
import { DEFAULT_SYSTEM_COLOR } from '@/utils/themePalette';

vi.mock('@/services/preferences.service', () => ({
  preferencesService: {
    getMyPreferences: vi.fn(),
    updateMyPreferences: vi.fn(),
  },
}));

const TEN_FAVORITES = [
  '#111111',
  '#222222',
  '#333333',
  '#444444',
  '#555555',
  '#666666',
  '#777777',
  '#888888',
  '#999999',
  '#AAAAAA',
];

function PreferencesProbe() {
  const {
    preferences,
    isSaving,
    errorMessage,
    setTheme,
    setColor,
    resetColor,
    toggleFavoriteColor,
    removeFavoriteColor,
  } = useUserPreferences();
  return (
    <div>
      <span data-testid="theme">{preferences.tema}</span>
      <span data-testid="color">{preferences.cor}</span>
      <span data-testid="favorites">{preferences.coresFavoritas.join(',')}</span>
      <span data-testid="saving">{isSaving ? 'true' : 'false'}</span>
      {errorMessage && <div role="alert">{errorMessage}</div>}
      <button type="button" onClick={() => void setTheme('ESCURO')}>
        Ativar escuro
      </button>
      <button type="button" onClick={() => void setTheme('CLARO')}>
        Ativar claro
      </button>
      <button type="button" onClick={() => void setColor('#166534')}>
        Cor verde
      </button>
      <button type="button" onClick={() => void setColor('#9333EA')}>
        Cor lilás
      </button>
      <button type="button" onClick={() => void resetColor()}>
        Restaurar cor
      </button>
      <button type="button" onClick={() => void toggleFavoriteColor('#1e88e5')}>
        Alternar favorito azul
      </button>
      <button type="button" onClick={() => void toggleFavoriteColor('#166534')}>
        Alternar favorito verde
      </button>
      <button type="button" onClick={() => void toggleFavoriteColor('#BBBBBB')}>
        Alternar favorito extra
      </button>
      <button type="button" onClick={() => void removeFavoriteColor('#1E88E5')}>
        Remover favorito azul
      </button>
    </div>
  );
}

function authValue(user: UserResponse | null): AuthContextValue {
  return {
    user,
    isAuthenticated: user !== null,
    login: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
  };
}

function renderWithUser(user: UserResponse | null) {
  return render(
    <AuthContext.Provider value={authValue(user)}>
      <PreferencesProvider>
        <PreferencesProbe />
      </PreferencesProvider>
    </AuthContext.Provider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  resetPreferencesDom();
});

describe('PreferencesProvider', () => {
  it('loads preferences including coresFavoritas on authentication and applies DOM tokens', async () => {
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'ESCURO',
      cor: '#7F1D1D',
      coresFavoritas: ['#1e88e5', '#166534'],
    });

    renderWithUser(tutorUser);

    await waitFor(() => {
      expect(screen.getByTestId('theme')).toHaveTextContent('ESCURO');
      expect(screen.getByTestId('color')).toHaveTextContent('#7F1D1D');
      expect(screen.getByTestId('favorites')).toHaveTextContent('#1E88E5,#166534');
    });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#7F1D1D',
    );
    expect(preferencesStore.read(tutorUser.id)).toEqual({
      tema: 'ESCURO',
      cor: '#7F1D1D',
      coresFavoritas: ['#1E88E5', '#166534'],
    });
  });

  it('falls back to CLARO, #000077, and empty favorites when initial fetch fails', async () => {
    vi.mocked(preferencesService.getMyPreferences).mockRejectedValue(new Error('network'));

    renderWithUser(studentUser);

    await waitFor(() => {
      expect(preferencesService.getMyPreferences).toHaveBeenCalledOnce();
    });
    expect(screen.getByTestId('theme')).toHaveTextContent('CLARO');
    expect(screen.getByTestId('color')).toHaveTextContent(DEFAULT_SYSTEM_COLOR);
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reads legacy cached preferences without coresFavoritas as empty list', async () => {
    localStorage.setItem(
      'pbl360.preferences',
      JSON.stringify({ userId: tutorUser.id, tema: 'ESCURO', cor: '#0F766E' }),
    );
    vi.mocked(preferencesService.getMyPreferences).mockRejectedValue(new Error('offline'));

    renderWithUser(tutorUser);

    expect(screen.getByTestId('theme')).toHaveTextContent('ESCURO');
    expect(screen.getByTestId('color')).toHaveTextContent('#0F766E');
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    await waitFor(() => expect(preferencesService.getMyPreferences).toHaveBeenCalledOnce());
    expect(preferencesStore.read(tutorUser.id)).toEqual({
      tema: 'ESCURO',
      cor: '#0F766E',
      coresFavoritas: [],
    });
  });

  it('updates theme, color, and restores default color while preserving coresFavoritas', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: DEFAULT_SYSTEM_COLOR,
      coresFavoritas: ['#1E88E5'],
    });
    vi.mocked(preferencesService.updateMyPreferences)
      .mockResolvedValueOnce({
        tema: 'ESCURO',
        cor: DEFAULT_SYSTEM_COLOR,
        coresFavoritas: ['#1E88E5'],
      })
      .mockResolvedValueOnce({
        tema: 'ESCURO',
        cor: '#166534',
        coresFavoritas: ['#1E88E5'],
      })
      .mockResolvedValueOnce({
        tema: 'ESCURO',
        cor: DEFAULT_SYSTEM_COLOR,
        coresFavoritas: ['#1E88E5'],
      });

    renderWithUser(tutorUser);
    await waitFor(() => expect(screen.getByTestId('favorites')).toHaveTextContent('#1E88E5'));

    await user.click(screen.getByRole('button', { name: 'Ativar escuro' }));
    expect(screen.getByTestId('theme')).toHaveTextContent('ESCURO');
    expect(screen.getByTestId('favorites')).toHaveTextContent('#1E88E5');

    await user.click(screen.getByRole('button', { name: 'Cor verde' }));
    expect(screen.getByTestId('color')).toHaveTextContent('#166534');
    expect(screen.getByTestId('favorites')).toHaveTextContent('#1E88E5');

    await user.click(screen.getByRole('button', { name: 'Restaurar cor' }));
    expect(screen.getByTestId('color')).toHaveTextContent(DEFAULT_SYSTEM_COLOR);
    expect(screen.getByTestId('favorites')).toHaveTextContent('#1E88E5');
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(1, { tema: 'ESCURO' });
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(2, { cor: '#166534' });
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(3, {
      cor: DEFAULT_SYSTEM_COLOR,
    });
  });

  it('toggles and removes favorite colors and persists them in localStorage', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: DEFAULT_SYSTEM_COLOR,
      coresFavoritas: [],
    });
    vi.mocked(preferencesService.updateMyPreferences)
      .mockResolvedValueOnce({
        tema: 'CLARO',
        cor: DEFAULT_SYSTEM_COLOR,
        coresFavoritas: ['#1E88E5'],
      })
      .mockResolvedValueOnce({
        tema: 'CLARO',
        cor: DEFAULT_SYSTEM_COLOR,
        coresFavoritas: [],
      });

    renderWithUser(tutorUser);
    await waitFor(() => expect(preferencesService.getMyPreferences).toHaveBeenCalledOnce());

    await user.click(screen.getByRole('button', { name: 'Alternar favorito azul' }));
    expect(screen.getByTestId('favorites')).toHaveTextContent('#1E88E5');
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(1, {
      coresFavoritas: ['#1E88E5'],
    });
    expect(preferencesStore.read(tutorUser.id)?.coresFavoritas).toEqual(['#1E88E5']);

    await user.click(screen.getByRole('button', { name: 'Remover favorito azul' }));
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(2, {
      coresFavoritas: [],
    });
    expect(preferencesStore.read(tutorUser.id)?.coresFavoritas).toEqual([]);
  });

  it('rolls back React state and localStorage completely when favorite update fails', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: '#0369A1',
      coresFavoritas: ['#166534'],
    });

    let rejectUpdate!: (err: Error) => void;
    vi.mocked(preferencesService.updateMyPreferences).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectUpdate = reject;
        }),
    );

    renderWithUser(tutorUser);
    await waitFor(() => expect(screen.getByTestId('favorites')).toHaveTextContent('#166534'));

    await user.click(screen.getByRole('button', { name: 'Alternar favorito azul' }));

    // Optimistic state and cache updated immediately
    expect(screen.getByTestId('favorites')).toHaveTextContent('#166534,#1E88E5');
    expect(preferencesStore.read(tutorUser.id)?.coresFavoritas).toEqual(['#166534', '#1E88E5']);

    await act(async () => {
      rejectUpdate(new Error('500'));
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(PREFERENCES_SAVE_ERROR_MESSAGE);
    expect(screen.getByTestId('favorites')).toHaveTextContent('#166534');
    expect(preferencesStore.read(tutorUser.id)).toEqual({
      tema: 'CLARO',
      cor: '#0369A1',
      coresFavoritas: ['#166534'],
    });
  });

  it('blocks adding an 11th favorite without calling API and shows limit error', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: DEFAULT_SYSTEM_COLOR,
      coresFavoritas: TEN_FAVORITES,
    });

    renderWithUser(tutorUser);
    await waitFor(() =>
      expect(screen.getByTestId('favorites')).toHaveTextContent(TEN_FAVORITES.join(',')),
    );

    await user.click(screen.getByRole('button', { name: 'Alternar favorito extra' }));

    expect(preferencesService.updateMyPreferences).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(FAVORITE_COLORS_LIMIT_MESSAGE);
    expect(screen.getByTestId('favorites')).toHaveTextContent(TEN_FAVORITES.join(','));
  });

  it('reverts to the last confirmed configuration and shows an alert when theme PUT fails', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: '#0369A1',
      coresFavoritas: [],
    });
    vi.mocked(preferencesService.updateMyPreferences).mockRejectedValue(new Error('500'));

    renderWithUser(tutorUser);
    await waitFor(() => expect(screen.getByTestId('color')).toHaveTextContent('#0369A1'));

    await user.click(screen.getByRole('button', { name: 'Ativar escuro' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(PREFERENCES_SAVE_ERROR_MESSAGE);
    expect(screen.getByTestId('theme')).toHaveTextContent('CLARO');
    expect(screen.getByTestId('color')).toHaveTextContent('#0369A1');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#0369A1',
    );
  });

  it('resets DOM and coresFavoritas on logout and isolates preferences across accounts', async () => {
    vi.mocked(preferencesService.getMyPreferences)
      .mockResolvedValueOnce({
        tema: 'ESCURO',
        cor: '#9333EA',
        coresFavoritas: ['#1E88E5', '#FFFF00'],
      })
      .mockResolvedValueOnce({
        tema: 'CLARO',
        cor: DEFAULT_SYSTEM_COLOR,
        coresFavoritas: [],
      });

    const { rerender } = renderWithUser(tutorUser);
    await waitFor(() => {
      expect(screen.getByTestId('theme')).toHaveTextContent('ESCURO');
      expect(screen.getByTestId('color')).toHaveTextContent('#9333EA');
      expect(screen.getByTestId('favorites')).toHaveTextContent('#1E88E5,#FFFF00');
    });
    expect(preferencesStore.read(tutorUser.id)).toEqual({
      tema: 'ESCURO',
      cor: '#9333EA',
      coresFavoritas: ['#1E88E5', '#FFFF00'],
    });
    expect(preferencesStore.read(studentUser.id)).toBeNull();

    // Logout resets DOM, favorites, and clears cached preferences
    rerender(
      <AuthContext.Provider value={authValue(null)}>
        <PreferencesProvider>
          <PreferencesProbe />
        </PreferencesProvider>
      </AuthContext.Provider>,
    );
    expect(screen.getByTestId('theme')).toHaveTextContent('CLARO');
    expect(screen.getByTestId('color')).toHaveTextContent(DEFAULT_SYSTEM_COLOR);
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(preferencesStore.read(tutorUser.id)).toBeNull();

    // Account B loads its own preferences without inheriting anything from Account A
    rerender(
      <AuthContext.Provider value={authValue(studentUser)}>
        <PreferencesProvider>
          <PreferencesProbe />
        </PreferencesProvider>
      </AuthContext.Provider>,
    );
    await waitFor(() => expect(preferencesService.getMyPreferences).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('theme')).toHaveTextContent('CLARO');
    expect(screen.getByTestId('color')).toHaveTextContent(DEFAULT_SYSTEM_COLOR);
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('serializes rapid consecutive color PUTs without flickering back to intermediate state', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: DEFAULT_SYSTEM_COLOR,
      coresFavoritas: [],
    });

    let resolveFirst!: (val: UserPreferences) => void;
    let resolveSecond!: (val: UserPreferences) => void;
    vi.mocked(preferencesService.updateMyPreferences)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    renderWithUser(tutorUser);
    await waitFor(() => expect(preferencesService.getMyPreferences).toHaveBeenCalledOnce());

    await user.click(screen.getByRole('button', { name: 'Cor verde' }));
    await user.click(screen.getByRole('button', { name: 'Cor lilás' }));

    // Optimistic UI shows the latest color immediately; second PUT waits for first PUT
    expect(screen.getByTestId('color')).toHaveTextContent('#9333EA');
    expect(screen.getByTestId('saving')).toHaveTextContent('true');
    expect(preferencesService.updateMyPreferences).toHaveBeenCalledTimes(1);
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(1, { cor: '#166534' });

    await act(async () => {
      resolveFirst({ tema: 'CLARO', cor: '#166534', coresFavoritas: [] });
    });

    // Intermediate confirmation must not overwrite optimistic #9333EA; second PUT is now sent
    expect(screen.getByTestId('color')).toHaveTextContent('#9333EA');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#9333EA',
    );
    expect(screen.getByTestId('saving')).toHaveTextContent('true');
    await waitFor(() => expect(preferencesService.updateMyPreferences).toHaveBeenCalledTimes(2));
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(2, { cor: '#9333EA' });

    await act(async () => {
      resolveSecond({ tema: 'CLARO', cor: '#9333EA', coresFavoritas: [] });
    });

    expect(screen.getByTestId('color')).toHaveTextContent('#9333EA');
    expect(screen.getByTestId('saving')).toHaveTextContent('false');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#9333EA',
    );
  });

  it('serializes setColor followed immediately by toggleFavoriteColor so final state preserves both', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: DEFAULT_SYSTEM_COLOR,
      coresFavoritas: [],
    });

    let resolveColorPut!: (val: UserPreferences) => void;
    let resolveFavoritePut!: (val: UserPreferences) => void;
    vi.mocked(preferencesService.updateMyPreferences)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveColorPut = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFavoritePut = resolve;
          }),
      );

    renderWithUser(tutorUser);
    await waitFor(() => expect(preferencesService.getMyPreferences).toHaveBeenCalledOnce());

    await user.click(screen.getByRole('button', { name: 'Cor verde' }));
    await user.click(screen.getByRole('button', { name: 'Alternar favorito verde' }));

    // Both updates are reflected optimistically while only the first PUT is in flight
    expect(screen.getByTestId('color')).toHaveTextContent('#166534');
    expect(screen.getByTestId('favorites')).toHaveTextContent('#166534');
    expect(screen.getByTestId('saving')).toHaveTextContent('true');
    expect(preferencesService.updateMyPreferences).toHaveBeenCalledTimes(1);
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(1, { cor: '#166534' });

    await act(async () => {
      resolveColorPut({ tema: 'CLARO', cor: '#166534', coresFavoritas: [] });
    });

    await waitFor(() => expect(preferencesService.updateMyPreferences).toHaveBeenCalledTimes(2));
    expect(preferencesService.updateMyPreferences).toHaveBeenNthCalledWith(2, {
      coresFavoritas: ['#166534'],
    });
    expect(screen.getByTestId('favorites')).toHaveTextContent('#166534');
    expect(screen.getByTestId('saving')).toHaveTextContent('true');

    await act(async () => {
      resolveFavoritePut({ tema: 'CLARO', cor: '#166534', coresFavoritas: ['#166534'] });
    });

    expect(screen.getByTestId('color')).toHaveTextContent('#166534');
    expect(screen.getByTestId('favorites')).toHaveTextContent('#166534');
    expect(screen.getByTestId('saving')).toHaveTextContent('false');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#166534',
    );
    expect(preferencesStore.read(tutorUser.id)).toEqual({
      tema: 'CLARO',
      cor: '#166534',
      coresFavoritas: ['#166534'],
    });
  });

  it('preserves earlier confirmed PUT when a subsequent queued PUT fails', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: '#0369A1',
      coresFavoritas: [],
    });

    let resolveColorPut!: (val: UserPreferences) => void;
    let rejectFavoritePut!: (err: Error) => void;
    vi.mocked(preferencesService.updateMyPreferences)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveColorPut = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectFavoritePut = reject;
          }),
      );

    renderWithUser(tutorUser);
    await waitFor(() => expect(screen.getByTestId('color')).toHaveTextContent('#0369A1'));

    await user.click(screen.getByRole('button', { name: 'Cor verde' }));
    await user.click(screen.getByRole('button', { name: 'Alternar favorito verde' }));

    await act(async () => {
      resolveColorPut({ tema: 'CLARO', cor: '#166534', coresFavoritas: [] });
    });

    await waitFor(() => expect(preferencesService.updateMyPreferences).toHaveBeenCalledTimes(2));

    await act(async () => {
      rejectFavoritePut(new Error('500'));
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(PREFERENCES_SAVE_ERROR_MESSAGE);
    expect(screen.getByTestId('saving')).toHaveTextContent('false');
    // Color confirmed by PUT #1 (#166534) is preserved; only failed favorite addition is rolled back
    expect(screen.getByTestId('color')).toHaveTextContent('#166534');
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#166534',
    );
    expect(preferencesStore.read(tutorUser.id)).toEqual({
      tema: 'CLARO',
      cor: '#166534',
      coresFavoritas: [],
    });
  });

  it('discards queued mutations and ignores stale responses on logout and account switch', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences)
      .mockResolvedValueOnce({
        tema: 'CLARO',
        cor: '#0369A1',
        coresFavoritas: [],
      })
      .mockResolvedValueOnce({
        tema: 'CLARO',
        cor: DEFAULT_SYSTEM_COLOR,
        coresFavoritas: [],
      });

    let resolveColorPut!: (val: UserPreferences) => void;
    vi.mocked(preferencesService.updateMyPreferences).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveColorPut = resolve;
        }),
    );

    const { rerender } = renderWithUser(tutorUser);
    await waitFor(() => expect(screen.getByTestId('color')).toHaveTextContent('#0369A1'));

    await user.click(screen.getByRole('button', { name: 'Cor verde' }));
    await user.click(screen.getByRole('button', { name: 'Alternar favorito verde' }));
    expect(screen.getByTestId('saving')).toHaveTextContent('true');
    expect(preferencesService.updateMyPreferences).toHaveBeenCalledTimes(1);

    // Logout while PUT #1 is in flight and PUT #2 is queued
    rerender(
      <AuthContext.Provider value={authValue(null)}>
        <PreferencesProvider>
          <PreferencesProbe />
        </PreferencesProvider>
      </AuthContext.Provider>,
    );

    expect(screen.getByTestId('saving')).toHaveTextContent('false');
    expect(screen.getByTestId('color')).toHaveTextContent(DEFAULT_SYSTEM_COLOR);
    expect(screen.getByTestId('favorites')).toHaveTextContent('');

    // Resolving User A's in-flight PUT #1 must not dispatch PUT #2 or touch logged-out state
    await act(async () => {
      resolveColorPut({ tema: 'CLARO', cor: '#166534', coresFavoritas: [] });
    });

    expect(preferencesService.updateMyPreferences).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('color')).toHaveTextContent(DEFAULT_SYSTEM_COLOR);
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    expect(preferencesStore.read(tutorUser.id)).toBeNull();

    // Switching to Account B keeps Account B isolated
    rerender(
      <AuthContext.Provider value={authValue(studentUser)}>
        <PreferencesProvider>
          <PreferencesProbe />
        </PreferencesProvider>
      </AuthContext.Provider>,
    );
    await waitFor(() => expect(preferencesService.getMyPreferences).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('color')).toHaveTextContent(DEFAULT_SYSTEM_COLOR);
    expect(screen.getByTestId('favorites')).toHaveTextContent('');
    expect(screen.getByTestId('saving')).toHaveTextContent('false');
  });

  it('resyncs DOM to confirmed preferences on no-op setColor/setTheme after an external DOM preview', async () => {
    const user = userEvent.setup();
    vi.mocked(preferencesService.getMyPreferences).mockResolvedValue({
      tema: 'CLARO',
      cor: '#166534',
      coresFavoritas: [],
    });

    renderWithUser(tutorUser);
    await waitFor(() => expect(screen.getByTestId('color')).toHaveTextContent('#166534'));

    applyPreferencesToDom({ tema: 'CLARO', cor: '#FFFFFF' });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#FFFFFF',
    );

    await user.click(screen.getByRole('button', { name: 'Cor verde' }));
    expect(preferencesService.updateMyPreferences).not.toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#166534',
    );

    applyPreferencesToDom({ tema: 'CLARO', cor: '#000000' });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#000000',
    );

    await user.click(screen.getByRole('button', { name: 'Ativar claro' }));
    expect(preferencesService.updateMyPreferences).not.toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#166534',
    );
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
