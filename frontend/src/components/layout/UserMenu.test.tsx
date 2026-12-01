import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@/contexts/authContext';
import {
  DEFAULT_PREFERENCES_CONTEXT,
  PreferencesContext,
  type PreferencesContextValue,
} from '@/contexts/preferencesContext';
import { UserMenuButton } from './UserMenu';
import { ROUTES } from '@/routes/paths';
import type { UserResponse } from '@/types/auth';

const mockUser: UserResponse = {
  id: 'user-1',
  nome: 'Maria Silva',
  email: 'maria@uefs.br',
  tipo: 'PROFESSOR',
  matricula: null,
  possuiFoto: false,
  ativo: true,
  criadoEm: '2026-01-01',
};

function renderUserMenu(prefOverrides: Partial<PreferencesContextValue> = {}) {
  const prefValue: PreferencesContextValue = {
    ...DEFAULT_PREFERENCES_CONTEXT,
    clearError: vi.fn(),
    ...prefOverrides,
  };
  const result = render(
    <AuthContext.Provider
      value={{
        user: mockUser,
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
        updateUser: vi.fn(),
      }}
    >
      <PreferencesContext.Provider value={prefValue}>
        <MemoryRouter>
          <UserMenuButton user={mockUser} />
        </MemoryRouter>
      </PreferencesContext.Provider>
    </AuthContext.Provider>,
  );
  return { ...result, prefValue };
}

describe('UserMenu', () => {
  it('renders Meu Perfil menu link pointing to /minha-conta without Em breve badge', async () => {
    const user = userEvent.setup();
    renderUserMenu();

    await user.click(screen.getByRole('button', { name: /abrir menu da conta/i }));

    const profileLink = screen.getByRole('link', { name: /meu perfil/i });
    expect(profileLink).toBeInTheDocument();
    expect(profileLink).toHaveAttribute('href', ROUTES.myAccount);
    expect(profileLink).not.toHaveTextContent('Em breve');
  });

  it('renders Informações adicionais button and opens popup with logo and legal links', async () => {
    const user = userEvent.setup();
    renderUserMenu();

    await user.click(screen.getByRole('button', { name: /abrir menu da conta/i }));

    const infoButton = screen.getByRole('button', { name: /informações adicionais/i });
    expect(infoButton).toBeInTheDocument();

    await user.click(infoButton);

    expect(screen.getByRole('heading', { name: 'Informações adicionais' })).toBeInTheDocument();
    expect(screen.getByLabelText('PBL360')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Termos de Uso e Política de Privacidade' }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Termos de Uso e Política de Privacidade' }),
    );
    expect(
      screen.getByRole('heading', { name: 'Termos de Uso e Política de Privacidade' }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/contato\.pbl360@gmail\.com/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /contato\.pbl360@gmail\.com/i }),
    ).not.toBeInTheDocument();
  });

  it('renders Personalização button in the drawer and opens customization popup', async () => {
    const user = userEvent.setup();
    renderUserMenu();

    await user.click(screen.getByRole('button', { name: /abrir menu da conta/i }));

    expect(screen.queryByRole('radiogroup', { name: 'Tema' })).not.toBeInTheDocument();

    const appearanceButton = screen.getByRole('button', { name: /personalização/i });
    const infoButton = screen.getByRole('button', { name: /informações adicionais/i });
    expect(appearanceButton).toBeInTheDocument();
    expect(
      Boolean(
        appearanceButton.compareDocumentPosition(infoButton) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    await user.click(appearanceButton);

    expect(screen.getByRole('heading', { name: 'Personalização' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Tema' })).toBeInTheDocument();
    expect(screen.getByLabelText('Código hexadecimal da cor')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /restaurar cor padrão/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fechar personalização' }));
    expect(screen.queryByRole('heading', { name: 'Personalização' })).not.toBeInTheDocument();
    expect(appearanceButton).toHaveFocus();
  });

  it('closes Personalização modal on Escape without closing the drawer, restores focus, and clears errors', async () => {
    const user = userEvent.setup();
    const { prefValue } = renderUserMenu();

    await user.click(screen.getByRole('button', { name: /abrir menu da conta/i }));
    const appearanceButton = screen.getByRole('button', { name: /personalização/i });
    await user.click(appearanceButton);

    expect(screen.getByRole('heading', { name: 'Personalização' })).toBeInTheDocument();
    expect(prefValue.clearError).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('heading', { name: 'Personalização' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: mockUser.nome })).toBeInTheDocument();
    expect(appearanceButton).toHaveFocus();
    expect(prefValue.clearError).toHaveBeenCalledTimes(2);
  });
});
