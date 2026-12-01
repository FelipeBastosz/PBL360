import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PREFERENCES_CONTEXT,
  PreferencesContext,
  type PreferencesContextValue,
} from '@/contexts/preferencesContext';
import { SYSTEM_COLOR_PALETTE } from '@/utils/themePalette';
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

afterEach(cleanup);

describe('AppearanceSection', () => {
  describe('color editor', () => {
    it('renders the spectrum slider with the hue slider', () => {
      renderSection({ preferences: { tema: 'CLARO', cor: '#9751F2' } });

      expect(screen.getByRole('slider', { name: 'Saturação e brilho' })).toBeInTheDocument();
      expect(screen.getByRole('slider', { name: 'Matiz' })).toBeInTheDocument();
    });

    it('syncs the HEX input with the RGB inputs for the current color', () => {
      renderSection({ preferences: { tema: 'CLARO', cor: '#9751F2' } });

      expect(screen.getByLabelText('Código hexadecimal da cor')).toHaveValue('#9751F2');
      expect(
        ['Vermelho (R)', 'Verde (G)', 'Azul (B)'].map(
          (label) => (screen.getByLabelText(label) as HTMLInputElement).value,
        ),
      ).toEqual(['151', '81', '242']);
    });

    it('calls setColor with the typed HEX value', async () => {
      const user = userEvent.setup();
      const { value } = renderSection();

      const hexInput = screen.getByLabelText('Código hexadecimal da cor');
      await user.clear(hexInput);
      await user.type(hexInput, '#0F766E');

      expect(value.setColor).toHaveBeenCalledWith('#0F766E');
    });

    it('calls setColor with the color rebuilt from an edited RGB channel', async () => {
      const user = userEvent.setup();
      const { value } = renderSection();

      const hexInput = screen.getByLabelText('Código hexadecimal da cor');
      await user.clear(hexInput);
      await user.type(hexInput, '#0F766E');
      const redInput = screen.getByLabelText('Vermelho (R)');
      await user.clear(redInput);
      await user.type(redInput, '255');

      expect(value.setColor).toHaveBeenLastCalledWith('#FF766E');
    });

    it('adjusts the hue with the keyboard arrows', async () => {
      const user = userEvent.setup();
      const { value } = renderSection({ preferences: { tema: 'CLARO', cor: '#9751F2' } });

      screen.getByRole('slider', { name: 'Matiz' }).focus();
      await user.keyboard('{ArrowRight}');

      expect(vi.mocked(value.setColor).mock.calls).toEqual([['#A751F2']]);
    });

    it('adjusts the spectrum with the keyboard arrows', async () => {
      const user = userEvent.setup();
      const { value } = renderSection({ preferences: { tema: 'CLARO', cor: '#9751F2' } });

      screen.getByRole('slider', { name: 'Saturação e brilho' }).focus();
      await user.keyboard('{ArrowLeft}');

      expect(vi.mocked(value.setColor).mock.calls).toEqual([['#9E5DF2']]);
    });
  });

  describe('theme selector', () => {
    it('moves focus to the dark theme with the arrow key', async () => {
      const user = userEvent.setup();
      renderSection();

      screen.getByRole('radio', { name: 'Claro' }).focus();
      await user.keyboard('{ArrowRight}');

      expect(screen.getByRole('radio', { name: 'Escuro' })).toHaveFocus();
    });

    it('calls setTheme with the focused theme on Enter', async () => {
      const user = userEvent.setup();
      const { value } = renderSection();

      screen.getByRole('radio', { name: 'Claro' }).focus();
      await user.keyboard('{ArrowRight}');
      await user.keyboard('{Enter}');

      expect(value.setTheme).toHaveBeenCalledWith('ESCURO');
    });
  });

  describe('suggested colors', () => {
    it('renders the ten palette swatches in order', () => {
      renderSection();

      const colorGroup = screen.getByRole('radiogroup', { name: 'Cores sugeridas' });
      const swatches = within(colorGroup).getAllByRole('radio');

      expect(swatches).toHaveLength(10);
      expect(swatches.map((el) => el.getAttribute('title'))).toEqual(
        SYSTEM_COLOR_PALETTE.map((c) => c.name),
      );
      expect(screen.getByText('Azul Padrão')).toBeInTheDocument();
    });

    it('moves focus to the next swatch with the arrow key', async () => {
      const user = userEvent.setup();
      renderSection();

      screen.getByRole('radio', { name: 'Vermelho Vinho' }).focus();
      await user.keyboard('{ArrowRight}');

      expect(screen.getByRole('radio', { name: 'Vermelho' })).toHaveFocus();
    });

    it('selects the focused swatch with the space key', async () => {
      const user = userEvent.setup();
      const { value } = renderSection();

      screen.getByRole('radio', { name: 'Vermelho Vinho' }).focus();
      await user.keyboard('{ArrowRight}');
      await user.keyboard(' ');

      expect(value.setColor).toHaveBeenCalledWith('#B91C1C');
    });
  });

  describe('reset color button', () => {
    it('is disabled while the default color is active', () => {
      renderSection({ preferences: { tema: 'CLARO', cor: '#000077' } });

      expect(screen.getByRole('button', { name: /restaurar cor padrão/i })).toBeDisabled();
    });

    it('calls resetColor when a custom color is active', async () => {
      const user = userEvent.setup();
      const { value } = renderSection({ preferences: { tema: 'ESCURO', cor: '#0F766E' } });

      const resetButton = screen.getByRole('button', { name: /restaurar cor padrão/i });
      expect(resetButton).toBeEnabled();

      await user.click(resetButton);
      expect(value.resetColor).toHaveBeenCalledOnce();
    });
  });

  it('shows the saving status with the error alert provided by context', () => {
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
