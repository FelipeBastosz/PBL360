import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppHeader } from './AppHeader';
import { BackHeader } from './BackHeader';
import { AuthContext } from '@/contexts/authContext';
import { ApiError } from '@/services/apiError';
import { sessionStore } from '@/services/sessionStore';
import { userService } from '@/services/user.service';
import { clearUserPhotoCache } from '@/hooks/useUserPhoto';
import { renderApp, sessionFor, studentUser } from '@/testing/renderApp';

vi.mock('@/services/user.service');
vi.mock('@/services/room.service', () => ({
  roomService: { list: async () => [], listMyRooms: async () => [] },
}));

describe('AppHeader', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
    clearUserPhotoCache();
  });

  it('shows the photo stored for the signed-in student', async () => {
    vi.mocked(userService.getPhoto).mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    sessionStore.save(sessionFor({ ...studentUser, possuiFoto: true }));
    renderApp('/turmas');

    const photo = await screen.findByRole('img', { name: 'Foto de Ana Souza' }, { timeout: 4000 });

    expect(photo.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(userService.getPhoto).toHaveBeenCalledWith(studentUser.id);
  });

  it('shows the initials when the user has no photo', async () => {
    sessionStore.save(sessionFor({ ...studentUser, possuiFoto: false }));
    renderApp('/turmas');

    expect(await screen.findByText('AS')).toBeInTheDocument();
    expect(userService.getPhoto).not.toHaveBeenCalled();
  });

  it('falls back to the initials when the photo cannot be loaded', async () => {
    vi.mocked(userService.getPhoto).mockRejectedValue(new ApiError(404, ['Foto não encontrada.']));
    sessionStore.save(sessionFor({ ...studentUser, possuiFoto: true }));
    renderApp('/turmas');

    expect(await screen.findByText('AS')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Foto de Ana Souza' })).not.toBeInTheDocument();
  });

  it('signs the user out', async () => {
    sessionStore.save(sessionFor(studentUser));
    const { user } = renderApp('/turmas');

    await user.click(await screen.findByRole('button', { name: 'Abrir menu da conta' }));
    await user.click(screen.getByRole('button', { name: 'Sair da conta' }));

    expect(
      await screen.findByRole('button', { name: 'Entrar' }, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(sessionStore.getToken()).toBeNull();
  });

  it('shows the page heading with a back link in place of the logo', () => {
    render(
      <AuthContext.Provider
        value={{
          user: null,
          isAuthenticated: false,
          login: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <MemoryRouter>
          <AppHeader
            title="Problema 1 - Prontuário Eletrônico"
            subtitle="Turma A"
            backUrl="/turmas/room-1/problemas/prob-1/sessoes/sess-1"
          />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Problema 1 - Prontuário Eletrônico',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Turma A')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar para a sessão/i })).toHaveAttribute(
      'href',
      '/turmas/room-1/problemas/prob-1/sessoes/sess-1',
    );
  });

  function renderBackHeader(onBack: () => void) {
    render(
      <AuthContext.Provider
        value={{
          user: null,
          isAuthenticated: false,
          login: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <MemoryRouter>
          <BackHeader title="Planning poker" subtitle="Sessão 1" onBack={onBack} />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
  }

  it('renders BackHeader with a back button instead of a back link', () => {
    renderBackHeader(vi.fn());

    expect(screen.getByRole('heading', { level: 1, name: 'Planning poker' })).toBeInTheDocument();
    expect(screen.getByText('Sessão 1')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /voltar/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeInTheDocument();
  });

  it('calls onBack once when the BackHeader back button is clicked', async () => {
    const onBack = vi.fn();
    renderBackHeader(onBack);

    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(onBack.mock.calls).toHaveLength(1);
  });
});
