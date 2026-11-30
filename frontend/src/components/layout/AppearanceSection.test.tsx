import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PREFERENCES_CONTEXT,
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
  initial = { tema: 'CLARO', cor: DEFAULT_SYSTEM_COLOR },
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

  return (
    <PreferencesContext.Provider
      value={{
        ...DEFAULT_PREFERENCES_CONTEXT,
        preferences,
        setColor,
        resetColor,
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
    renderSection({ preferences: { tema: 'CLARO', cor: '#9751F2' } });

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
    const { value } = renderSection({ preferences: { tema: 'CLARO', cor: '#9751F2' } });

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
      <StatefulAppearanceHarness initial={{ tema: 'CLARO', cor: '#166534' }} failColor="#FF0000" />,
    );
    const rollbackHexInput = screen.getByLabelText('Código hexadecimal da cor');
    await user.clear(rollbackHexInput);
    await user.type(rollbackHexInput, '#FF0000');
    expect(rollbackHexInput).toHaveValue('#166534');
  });

  it('reverts DOM preview on pointerCancel and on unmount during drag', () => {
    applyPreferencesToDom({ tema: 'CLARO', cor: '#0F766E' });
    const { unmount } = renderSection({ preferences: { tema: 'CLARO', cor: '#0F766E' } });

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
    const { unmount } = renderSection({ preferences: { tema: 'CLARO', cor: '#0F766E' } });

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
      preferences: { tema: 'CLARO', cor: '#000077' },
    });

    expect(screen.getByRole('button', { name: /restaurar cor padrão/i })).toBeDisabled();
    unmount();

    const { value } = renderSection({
      preferences: { tema: 'ESCURO', cor: '#0F766E' },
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
});
