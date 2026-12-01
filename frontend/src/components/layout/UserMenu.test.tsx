import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '@/contexts/authContext';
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

function renderUserMenu() {
  return render(
    <AuthContext.Provider
      value={{
        user: mockUser,
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
        updateUser: vi.fn(),
      }}
    >
      <MemoryRouter>
        <UserMenuButton user={mockUser} />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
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

  it('opens the additional information popup with the logo from the drawer', async () => {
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
  });

  it('shows the contact email as plain text in the legal terms from the popup', async () => {
    const user = userEvent.setup();
    renderUserMenu();

    await user.click(screen.getByRole('button', { name: /abrir menu da conta/i }));
    await user.click(screen.getByRole('button', { name: /informações adicionais/i }));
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

  describe('customization', () => {
    it('lists Personalização before Informações adicionais in the drawer', async () => {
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
    });

    it('opens the customization popup with the theme and color controls', async () => {
      const user = userEvent.setup();
      renderUserMenu();

      await user.click(screen.getByRole('button', { name: /abrir menu da conta/i }));
      await user.click(screen.getByRole('button', { name: /personalização/i }));

      expect(screen.getByRole('heading', { name: 'Personalização' })).toBeInTheDocument();
      expect(screen.getByRole('radiogroup', { name: 'Tema' })).toBeInTheDocument();
      expect(screen.getByLabelText('Código hexadecimal da cor')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /restaurar cor padrão/i })).toBeInTheDocument();
    });

    it('closes the customization popup from its close button', async () => {
      const user = userEvent.setup();
      renderUserMenu();

      await user.click(screen.getByRole('button', { name: /abrir menu da conta/i }));
      await user.click(screen.getByRole('button', { name: /personalização/i }));
      await user.click(screen.getByRole('button', { name: 'Fechar personalização' }));

      expect(screen.queryByRole('heading', { name: 'Personalização' })).not.toBeInTheDocument();
    });
  });
});
