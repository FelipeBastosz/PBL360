import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PREFERENCES_CONTEXT,
  FAVORITE_COLORS_LIMIT_MESSAGE,
  PreferencesContext,
  type PreferencesContextValue,
} from '@/contexts/preferencesContext';
import { applyPreferencesToDom, resetPreferencesDom } from '@/utils/themeDom';
import { AppearanceModal } from './AppearanceModal';

function renderModal(
  props: { isOpen?: boolean; onClose?: () => void } = {},
  contextOverrides: Partial<PreferencesContextValue> = {},
) {
  const onClose = props.onClose ?? vi.fn();
  const value: PreferencesContextValue = {
    ...DEFAULT_PREFERENCES_CONTEXT,
    setTheme: vi.fn().mockResolvedValue(true),
    setColor: vi.fn().mockResolvedValue(true),
    resetColor: vi.fn().mockResolvedValue(true),
    toggleFavoriteColor: vi.fn().mockResolvedValue(true),
    removeFavoriteColor: vi.fn().mockResolvedValue(true),
    clearError: vi.fn(),
    ...contextOverrides,
  };

  const result = render(
    <PreferencesContext.Provider value={value}>
      <AppearanceModal isOpen={props.isOpen ?? true} onClose={onClose} />
    </PreferencesContext.Provider>,
  );

  return { ...result, onClose, value };
}

afterEach(() => {
  resetPreferencesDom();
  vi.restoreAllMocks();
});

describe('AppearanceModal', () => {
  it('focuses the dialog on open and clears errors on open and close', () => {
    const { rerender, value } = renderModal();

    expect(screen.getByRole('dialog')).toHaveFocus();
    expect(value.clearError).toHaveBeenCalledTimes(1);

    rerender(
      <PreferencesContext.Provider value={value}>
        <AppearanceModal isOpen={false} onClose={vi.fn()} />
      </PreferencesContext.Provider>,
    );

    expect(value.clearError).toHaveBeenCalledTimes(2);
  });

  it('closes on Escape key and on backdrop click', async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    const dialog = screen.getByRole('dialog');
    const backdrop = dialog.querySelector('button[aria-hidden="true"]');
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('reverts DOM preview to persisted preferences if closed mid-drag', () => {
    applyPreferencesToDom({ tema: 'CLARO', cor: '#166534' });
    const { rerender, value } = renderModal(
      { isOpen: true },
      { preferences: { tema: 'CLARO', cor: '#166534', coresFavoritas: [] } },
    );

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

    fireEvent.pointerDown(spectrum, { clientX: 100, clientY: 0, pointerId: 1, isPrimary: true });
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).not.toBe(
      '#166534',
    );

    // Close modal before pointerUp (e.g. pressing Escape mid-drag)
    rerender(
      <PreferencesContext.Provider value={value}>
        <AppearanceModal isOpen={false} onClose={vi.fn()} />
      </PreferencesContext.Provider>,
    );

    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe(
      '#166534',
    );
  });

  it('allows favoriting, applying, and removing favorite colors inside the modal', async () => {
    const user = userEvent.setup();
    const { value } = renderModal(
      { isOpen: true },
      {
        preferences: {
          tema: 'ESCURO',
          cor: '#0F766E',
          coresFavoritas: ['#1E88E5'],
        },
      },
    );

    const favoriteToggle = screen.getByRole('button', { name: 'Favoritar cor Verde Petróleo' });
    expect(favoriteToggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(favoriteToggle);
    expect(value.toggleFavoriteColor).toHaveBeenCalledWith('#0F766E');

    await user.click(screen.getByRole('radio', { name: 'Aplicar cor favorita #1E88E5' }));
    expect(value.setColor).toHaveBeenCalledWith('#1E88E5');

    await user.click(screen.getByRole('button', { name: 'Remover #1E88E5 das cores favoritas' }));
    expect(value.removeFavoriteColor).toHaveBeenCalledWith('#1E88E5');
  });

  it('keeps constant aria-label with aria-pressed="true" when active color is already favorited', () => {
    renderModal(
      { isOpen: true },
      {
        preferences: {
          tema: 'ESCURO',
          cor: '#1E88E5',
          coresFavoritas: ['#1E88E5'],
        },
      },
    );

    const favoriteToggle = screen.getByRole('button', { name: 'Favoritar cor #1E88E5' });
    expect(favoriteToggle).toHaveAttribute('aria-pressed', 'true');
    expect(favoriteToggle).toHaveAttribute('title', 'Remover dos favoritos');
  });

  it('shows favorite limit notice on demand and clears it when the modal closes and reopens', async () => {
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
      '#AAAAAA',
    ];
    const { rerender, value, onClose } = renderModal(
      { isOpen: true },
      { preferences: { tema: 'CLARO', cor: '#000077', coresFavoritas: tenColors } },
    );

    expect(screen.getByText('10/10')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Favoritar cor Azul Padrão' }));
    expect(value.toggleFavoriteColor).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(FAVORITE_COLORS_LIMIT_MESSAGE);

    // Close and reopen the modal: notice must be cleared
    rerender(
      <PreferencesContext.Provider value={value}>
        <AppearanceModal isOpen={false} onClose={onClose} />
      </PreferencesContext.Provider>,
    );
    rerender(
      <PreferencesContext.Provider value={value}>
        <AppearanceModal isOpen={true} onClose={onClose} />
      </PreferencesContext.Provider>,
    );

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
