import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PREFERENCES_CONTEXT,
  FAVORITE_COLORS_LIMIT_MESSAGE,
  PreferencesContext,
  type PreferencesContextValue,
} from '@/contexts/preferencesContext';
import type { UserPreferences } from '@/types/preferences';
import { applyPreferencesToDom, resetPreferencesDom } from '@/utils/themeDom';
import { DEFAULT_SYSTEM_COLOR, SYSTEM_COLOR_PALETTE } from '@/utils/themePalette';
import { AppearanceSection } from './AppearanceSection';

function renderSection(overrides: Partial<PreferencesContextValue> = {}) {
  const value: PreferencesContextValue = {
    ...DEFAULT_PREFERENCES_CONTEXT,
    setTheme: vi.fn().mockResolvedValue(true),
    setColor: vi.fn().mockResolvedValue(true),
    resetColor: vi.fn().mockResolvedValue(true),
    toggleFavoriteColor: vi.fn().mockResolvedValue(true),
    removeFavoriteColor: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
  const result = render(
    <PreferencesContext.Provider value={value}>
      <AppearanceSection />
    </PreferencesContext.Provider>,
  );
  return { ...result, value };
}

function StatefulAppearanceHarness({
  initial = { tema: 'CLARO', cor: DEFAULT_SYSTEM_COLOR, coresFavoritas: [] },
  failColor,
}: {
  initial?: UserPreferences;
  failColor?: string;
}) {
  const [preferences, setPreferences] = useState<UserPreferences>(initial);

  const setColor = vi.fn(async (hex: string) => {
    if (failColor && hex === failColor) {
      setPreferences(initial);
      return false;
    }
    setPreferences((prev) => ({ ...prev, cor: hex }));
    return true;
  });

  const resetColor = vi.fn(() => setColor(DEFAULT_SYSTEM_COLOR));

  const toggleFavoriteColor = vi.fn(async (hex: string) => {
    setPreferences((prev) => {
      const exists = prev.coresFavoritas.includes(hex);
      const coresFavoritas = exists
        ? prev.coresFavoritas.filter((c) => c !== hex)
        : [...prev.coresFavoritas, hex];
      return { ...prev, coresFavoritas };
    });
    return true;
  });

  const removeFavoriteColor = vi.fn(async (hex: string) => {
    setPreferences((prev) => ({
      ...prev,
      coresFavoritas: prev.coresFavoritas.filter((c) => c !== hex),
    }));
    return true;
  });

  return (
    <PreferencesContext.Provider
      value={{
        ...DEFAULT_PREFERENCES_CONTEXT,
        preferences,
        setColor,
        resetColor,
        toggleFavoriteColor,
        removeFavoriteColor,
      }}
    >
      <AppearanceSection />
    </PreferencesContext.Provider>
  );
}

afterEach(() => {
  cleanup();
  resetPreferencesDom();
  vi.restoreAllMocks();
});

describe('AppearanceSection', () => {
  it('renders spectrum slider, hue slider, and synced HEX and RGB inputs', () => {
    renderSection({ preferences: { tema: 'CLARO', cor: '#9751F2', coresFavoritas: [] } });

    expect(screen.getByRole('slider', { name: 'Saturação e brilho' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Matiz' })).toBeInTheDocument();
    expect(screen.getByLabelText('Código hexadecimal da cor')).toHaveValue('#9751F2');
    expect(screen.getByLabelText('Vermelho (R)')).toHaveValue('151');
    expect(screen.getByLabelText('Verde (G)')).toHaveValue('81');
    expect(screen.getByLabelText('Azul (B)')).toHaveValue('242');
  });

  it('calls setTheme via keyboard navigation and calls setColor when editing HEX or committing RGB', async () => {
    const user = userEvent.setup();
    const { value } = renderSection();

    const lightRadio = screen.getByRole('radio', { name: 'Claro' });
    const darkRadio = screen.getByRole('radio', { name: 'Escuro' });

    lightRadio.focus();
    await user.keyboard('{ArrowRight}');
    expect(darkRadio).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(value.setTheme).toHaveBeenCalledWith('ESCURO');

    const hexInput = screen.getByLabelText('Código hexadecimal da cor');
    await user.clear(hexInput);
    await user.type(hexInput, '#0F766E');
    expect(value.setColor).toHaveBeenCalledWith('#0F766E');

    const redInput = screen.getByLabelText('Vermelho (R)');
    await user.clear(redInput);
    await user.type(redInput, '255');
    await user.keyboard('{Enter}');
    expect(value.setColor).toHaveBeenLastCalledWith('#FF0077');
  });

  it('adjusts hue and spectrum via keyboard arrows and commits on blur', async () => {
    const user = userEvent.setup();
    const { value } = renderSection({
      preferences: { tema: 'CLARO', cor: '#9751F2', coresFavoritas: [] },
    });

    const hueSlider = screen.getByRole('slider', { name: 'Matiz' });
    act(() => {
      hueSlider.focus();
    });
    await user.keyboard('{ArrowRight}');
    await user.tab();
    expect(value.setColor).toHaveBeenCalledTimes(1);

    const spectrum = screen.getByRole('slider', { name: 'Saturação e brilho' });
    act(() => {
      spectrum.focus();
    });
    await user.keyboard('{ArrowLeft}');
    await user.tab();
    expect(value.setColor).toHaveBeenCalledTimes(2);
  });

  it('restores default color cleanly after changing from #000077 without closing, and handles rollback', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<StatefulAppearanceHarness />);

    const hexInput = screen.getByLabelText('Código hexadecimal da cor');
    expect(hexInput).toHaveValue('#000077');

    await user.clear(hexInput);
    await user.type(hexInput, '#0F766E');
    expect(hexInput).toHaveValue('#0F766E');

    await user.click(screen.getByRole('button', { name: /restaurar cor padrão/i }));
    expect(hexInput).toHaveValue('#000077');
    unmount();

    // Rollback scenario: PUT fails for #FF0000 and reverts to #166534
    render(
      <StatefulAppearanceHarness
        initial={{ tema: 'CLARO', cor: '#166534', coresFavoritas: [] }}
        failColor="#FF0000"
      />,
    );
    const rollbackHexInput = screen.getByLabelText('Código hexadecimal da cor');
    await user.clear(rollbackHexInput);
    await user.type(rollbackHexInput, '#FF0000');
    expect(rollbackHexInput).toHaveValue('#166534');
  });

  it('reverts DOM preview on pointerCancel and on unmount during drag', () => {
    applyPreferencesToDom({ tema: 'CLARO', cor: '#0F766E' });
    const { unmount } = renderSection({
      preferences: { tema: 'CLARO', cor: '#0F766E', coresFavoritas: [] },
    });

    const spectrum = screen.getByRole('slider', { name: 'Saturação e brilho' });
    vi.spyOn(spectrum, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(spectrum, { clientX: 0, clientY: 0, pointerId: 1, isPrimary: true });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#FFFFFF',
    );

    fireEvent.pointerCancel(spectrum, { pointerId: 1 });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#0F766E',
    );

    fireEvent.pointerDown(spectrum, { clientX: 0, clientY: 100, pointerId: 2, isPrimary: true });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#000000',
    );

    unmount();
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#0F766E',
    );
  });

  it('restores confirmed DOM tokens when selecting already-confirmed color or theme during active preview', async () => {
    const user = userEvent.setup();
    applyPreferencesToDom({ tema: 'CLARO', cor: '#0F766E' });
    const { unmount } = renderSection({
      preferences: { tema: 'CLARO', cor: '#0F766E', coresFavoritas: [] },
    });

    const spectrum = screen.getByRole('slider', { name: 'Saturação e brilho' });
    vi.spyOn(spectrum, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      toJSON: () => ({}),
    });

    // Activate DOM preview then click already-confirmed swatch
    fireEvent.pointerDown(spectrum, { clientX: 0, clientY: 0, pointerId: 1, isPrimary: true });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#FFFFFF',
    );

    await user.click(screen.getByRole('radio', { name: 'Verde Petróleo' }));
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#0F766E',
    );

    // Activate DOM preview again then click already-confirmed theme
    fireEvent.pointerDown(spectrum, { clientX: 0, clientY: 100, pointerId: 2, isPrimary: true });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#000000',
    );

    await user.click(screen.getByRole('radio', { name: 'Claro' }));
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#0F766E',
    );
    expect(document.documentElement.dataset.theme).toBe('light');

    unmount();
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#0F766E',
    );
  });

  it('renders all 10 suggested colors and selects a swatch on click or keyboard navigation', async () => {
    const user = userEvent.setup();
    const { value } = renderSection();

    const colorGroup = screen.getByRole('radiogroup', { name: 'Cores sugeridas' });
    const swatches = within(colorGroup).getAllByRole('radio');

    expect(swatches).toHaveLength(10);
    expect(swatches.map((el) => el.getAttribute('title'))).toEqual(
      SYSTEM_COLOR_PALETTE.map((c) => c.name),
    );
    expect(screen.getByText('Azul Padrão')).toBeInTheDocument();

    const firstSwatch = screen.getByRole('radio', { name: 'Vermelho Vinho' });
    const secondSwatch = screen.getByRole('radio', { name: 'Vermelho' });
    firstSwatch.focus();
    await user.keyboard('{ArrowRight}');
    expect(secondSwatch).toHaveFocus();
    await user.keyboard(' ');
    expect(value.setColor).toHaveBeenCalledWith('#B91C1C');
  });

  it('disables Restaurar cor padrão when default color is active and calls resetColor otherwise', async () => {
    const user = userEvent.setup();
    const { unmount } = renderSection({
      preferences: { tema: 'CLARO', cor: '#000077', coresFavoritas: [] },
    });

    expect(screen.getByRole('button', { name: /restaurar cor padrão/i })).toBeDisabled();
    unmount();

    const { value } = renderSection({
      preferences: { tema: 'ESCURO', cor: '#0F766E', coresFavoritas: [] },
    });

    const resetButton = screen.getByRole('button', { name: /restaurar cor padrão/i });
    expect(resetButton).toBeEnabled();

    await user.click(resetButton);
    expect(value.resetColor).toHaveBeenCalledOnce();
  });

  it('shows saving status and error alert when provided by context', () => {
    renderSection({
      isSaving: true,
      errorMessage: 'Não foi possível salvar suas preferências.',
    });

    expect(screen.getByText('Salvando...')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível salvar suas preferências.',
    );
  });

  it('favorites preset and custom colors, applies a favorite on click, and removes without applying', async () => {
    const user = userEvent.setup();
    render(<StatefulAppearanceHarness />);

    expect(screen.getByText(/nenhuma cor favorita salva/i)).toBeInTheDocument();

    // Favorite a preset color
    await user.click(screen.getByRole('radio', { name: 'Verde Petróleo' }));
    const favButton = screen.getByRole('button', { name: 'Favoritar cor Verde Petróleo' });
    expect(favButton).toHaveAttribute('aria-pressed', 'false');
    expect(favButton).toHaveAttribute('title', 'Favoritar cor atual');
    await user.click(favButton);

    const activeFavButton = screen.getByRole('button', { name: 'Favoritar cor Verde Petróleo' });
    expect(activeFavButton).toHaveAttribute('aria-pressed', 'true');
    expect(activeFavButton).toHaveAttribute('title', 'Remover dos favoritos');

    // Favorite a custom color via HEX input
    const hexInput = screen.getByLabelText('Código hexadecimal da cor');
    await user.clear(hexInput);
    await user.type(hexInput, '#1E88E5');
    await user.click(screen.getByRole('button', { name: 'Favoritar cor #1E88E5' }));

    const favoritesGroup = screen.getByRole('radiogroup', { name: 'Cores favoritas' });
    expect(within(favoritesGroup).getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByText('2/10')).toBeInTheDocument();

    // Apply previously saved favorite color with 1 click
    await user.click(
      within(favoritesGroup).getByRole('radio', { name: 'Aplicar cor favorita Verde Petróleo' }),
    );
    expect(hexInput).toHaveValue('#0F766E');

    // Remove #1E88E5 without changing the active color (#0F766E)
    await user.click(screen.getByRole('button', { name: 'Remover #1E88E5 das cores favoritas' }));
    expect(within(favoritesGroup).getAllByRole('radio')).toHaveLength(1);
    expect(hexInput).toHaveValue('#0F766E');
  });

  it('supports keyboard navigation inside favorite colors grid and keyboard removal', async () => {
    const user = userEvent.setup();
    const { value } = renderSection({
      preferences: {
        tema: 'CLARO',
        cor: '#000077',
        coresFavoritas: ['#0F766E', '#1E88E5', '#FFFF00'],
      },
    });

    const favoritesGroup = screen.getByRole('radiogroup', { name: 'Cores favoritas' });
    const firstFav = within(favoritesGroup).getByRole('radio', {
      name: 'Aplicar cor favorita Verde Petróleo',
    });
    const secondFav = within(favoritesGroup).getByRole('radio', {
      name: 'Aplicar cor favorita #1E88E5',
    });

    firstFav.focus();
    await user.keyboard('{ArrowRight}');
    expect(secondFav).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(value.setColor).toHaveBeenCalledWith('#1E88E5');

    // Tab to the remove button of the second favorite and press Enter
    await user.tab();
    const removeSecond = screen.getByRole('button', {
      name: 'Remover #1E88E5 das cores favoritas',
    });
    expect(removeSecond).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(value.removeFavoriteColor).toHaveBeenCalledWith('#1E88E5');
    expect(value.setColor).toHaveBeenCalledTimes(1);
  });

  it('shows limit notice only on demand at 10 favorites without calling API, and clears on remove or favorite selection', async () => {
    const user = userEvent.setup();
    const tenColors = [
      '#111111',
      '#222222',
      '#333333',
      '#444444',
      '#555555',
      '#666666',
      '#777777',
      '#888888',
      '#999999',
      '#FFFF00',
    ];

    const { value, unmount } = renderSection({
      preferences: { tema: 'CLARO', cor: '#000077', coresFavoritas: tenColors },
    });

    // Passive 10/10 counter is shown, but no permanent banner appears initially
    expect(screen.getByText('10/10')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Favoritar stays clickable and displays warning on demand without triggering API
    const favButton = screen.getByRole('button', { name: 'Favoritar cor Azul Padrão' });
    expect(favButton).toBeEnabled();
    await user.click(favButton);

    expect(value.toggleFavoriteColor).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(FAVORITE_COLORS_LIMIT_MESSAGE);

    // Selecting an already-favorited color clears the notice automatically
    await user.click(screen.getByRole('radio', { name: 'Aplicar cor favorita #FFFF00' }));
    expect(value.setColor).toHaveBeenCalledWith('#FFFF00');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    unmount();

    // Stateful flow: trigger notice, remove a favorite, verify notice clears and stays cleared
    render(
      <StatefulAppearanceHarness
        initial={{ tema: 'CLARO', cor: '#000077', coresFavoritas: tenColors }}
      />,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Favoritar cor Azul Padrão' }));
    expect(screen.getByRole('status')).toHaveTextContent(FAVORITE_COLORS_LIMIT_MESSAGE);

    await user.click(screen.getByRole('button', { name: 'Remover #111111 das cores favoritas' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('9/10')).toBeInTheDocument();

    // High-contrast dark check icon remains applied on light favorite swatches like #FFFF00
    await user.click(screen.getByRole('radio', { name: 'Aplicar cor favorita #FFFF00' }));
    const favoriteBtn = screen.getByRole('button', { name: 'Favoritar cor #FFFF00' });
    expect(favoriteBtn).toBeEnabled();
    expect(favoriteBtn).toHaveAttribute('aria-pressed', 'true');
    expect(favoriteBtn).toHaveAttribute('title', 'Remover dos favoritos');
    expect(screen.getByRole('radio', { name: 'Aplicar cor favorita #FFFF00' })).toHaveStyle({
      color: 'rgb(15, 23, 42)',
    });
  });

  it('restores focus cleanly after removing middle, last, and only favorite colors via keyboard', async () => {
    const user = userEvent.setup();
    render(
      <StatefulAppearanceHarness
        initial={{
          tema: 'CLARO',
          cor: '#000077',
          coresFavoritas: ['#0F766E', '#1E88E5', '#FFFF00'],
        }}
      />,
    );

    // Removing the middle item (#1E88E5) via Enter moves focus to the swatch now at index 1 (#FFFF00)
    const removeMiddle = screen.getByRole('button', {
      name: 'Remover #1E88E5 das cores favoritas',
    });
    act(() => {
      removeMiddle.focus();
    });
    await user.keyboard('{Enter}');
    expect(screen.getByRole('radio', { name: 'Aplicar cor favorita #FFFF00' })).toHaveFocus();

    // Removing the last item (#FFFF00) via Space moves focus to the previous swatch (Verde Petróleo)
    const removeLast = screen.getByRole('button', {
      name: 'Remover #FFFF00 das cores favoritas',
    });
    act(() => {
      removeLast.focus();
    });
    await user.keyboard(' ');
    expect(
      screen.getByRole('radio', { name: 'Aplicar cor favorita Verde Petróleo' }),
    ).toHaveFocus();

    // Removing the only remaining item moves focus to the empty state paragraph instead of document.body
    const removeOnly = screen.getByRole('button', {
      name: 'Remover Verde Petróleo das cores favoritas',
    });
    act(() => {
      removeOnly.focus();
    });
    await user.keyboard('{Enter}');
    const emptyState = screen.getByText(/nenhuma cor favorita salva/i);
    expect(emptyState).toHaveFocus();
    expect(document.activeElement).not.toBe(document.body);
  });

  it('does not steal focus when favorite colors change externally', () => {
    const { rerender, value } = renderSection({
      preferences: { tema: 'CLARO', cor: '#000077', coresFavoritas: ['#0F766E'] },
    });

    const hexInput = screen.getByLabelText('Código hexadecimal da cor');
    act(() => {
      hexInput.focus();
    });
    expect(hexInput).toHaveFocus();

    rerender(
      <PreferencesContext.Provider
        value={{
          ...value,
          preferences: { tema: 'CLARO', cor: '#000077', coresFavoritas: [] },
        }}
      >
        <AppearanceSection />
      </PreferencesContext.Provider>,
    );

    expect(hexInput).toHaveFocus();
  });
});
