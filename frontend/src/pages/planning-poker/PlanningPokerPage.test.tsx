import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { tutorUser } from '@/testing/renderApp';
import PlanningPokerPage from './PlanningPokerPage';
import { aState, anActions } from './pokerTestFixtures';

vi.mock('@/hooks/usePlanningPoker', () => ({
  usePlanningPoker: () => ({
    state: aState(),
    connection: 'live',
    isClosed: false,
    isLoading: false,
    loadError: null,
    refresh: vi.fn(),
  }),
}));

vi.mock('./usePokerHeading', () => ({
  usePokerHeading: () => ({
    sessionLabel: 'Sessão 3 · 12 out',
    subtitle: 'Sessão 3 · 12 out · Problema 1',
  }),
}));

vi.mock('./usePokerActions', () => ({
  usePokerActions: () => anActions(),
}));

vi.mock('@/services/user.service', () => ({
  userService: { getPhoto: vi.fn().mockRejectedValue(new Error('sem foto')) },
}));

const renderPage = () =>
  render(
    <AuthContext.Provider
      value={{
        user: tutorUser,
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1/sessoes/sess-1/poker']}>
        <Routes>
          <Route
            path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId/poker"
            element={<PlanningPokerPage />}
          />
          <Route
            path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId"
            element={<div>Hub da sessão</div>}
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

describe('PlanningPokerPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders the BackHeader with the poker heading', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Planning poker' })).toBeInTheDocument();
    expect(screen.getByText('Sessão 3 · 12 out · Problema 1')).toBeInTheDocument();
  });

  it('navigates back to the session hub when clicking Voltar', async () => {
    renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.getByText('Hub da sessão')).toBeInTheDocument();
  });
});
