import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ApiError } from '@/services/apiError';
import { evaluationService } from '@/services/evaluation.service';
import { problemService } from '@/services/problem.service';
import { sessionService } from '@/services/session.service';
import type { UserResponse } from '@/types/auth';
import type { Problem } from '@/types/problem';
import type { Session, SessionReleasesResponse } from '@/types/session';
import SessionHubPage from './SessionHubPage';

vi.mock('@/services/evaluation.service', () => ({
  evaluationService: {
    getSelfAssessment: vi.fn(),
    getMyEvaluationsSummary: vi.fn(),
    listSessionPeers: vi.fn(),
  },
}));

vi.mock('@/services/problem.service', () => ({
  problemService: { getById: vi.fn() },
}));

vi.mock('@/services/session.service', () => ({
  sessionService: {
    getById: vi.fn(),
    getForMember: vi.fn(),
    listAttachments: vi.fn().mockResolvedValue([]),
    getReleases: vi.fn(),
    getGeneralEvaluations: vi.fn().mockResolvedValue([]),
    saveGeneralEvaluation: vi.fn(),
  },
}));

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: vi.fn() }),
}));

const mockTeacher: UserResponse = {
  id: '1',
  nome: 'Professor Fulano',
  email: 'prof@test.com',
  tipo: 'PROFESSOR',
  matricula: null,
  possuiFoto: false,
  ativo: true,
  criadoEm: '2026-01-01',
};

const mockProblem: Problem = {
  id: 'prob-1',
  salaId: 'room-1',
  titulo: 'Problema 01 - Diagnóstico',
  descricao: null,
  ordem: 1,
  dataInicio: null,
  dataFim: null,
  tabelaId: null,
  autoavaliacaoLiberada: false,
  avaliacaoEntreParesLiberada: false,
  liberadoEm: null,
  prazoAutoavaliacao: null,
  criadoPor: 'tutor-1',
  criadoEm: '2026-01-01',
  atualizadoEm: '2026-01-01',
};

const mockSession: Session = {
  id: 'sess-1',
  titulo: 'Sessão 1',
  descricao: 'Primeiro encontro tutorial',
  data: '12-08-2026',
  ordem: 1,
  status: 'agendada',
};

const mockReleases: SessionReleasesResponse = {
  autoavaliacao: { liberada: false, prazo: null, enviadas: 0, esperadas: 10 },
  pares: { liberada: false, prazo: null, enviadas: 0, esperadas: 10 },
  atualizadoEm: '2026-01-01T00:00:00.000Z',
  atualizadoPor: 'tutor-1',
};

const mockStudent: UserResponse = {
  ...mockTeacher,
  id: '2',
  nome: 'Aluno Ciclano',
  email: 'aluno@test.com',
  tipo: 'ALUNO',
  matricula: '123456',
};

function renderPage(user: UserResponse = mockTeacher) {
  return render(
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1/sessoes/sess-1']}>
        <Routes>
          <Route
            path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId"
            element={<SessionHubPage />}
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('SessionHubPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(evaluationService.getSelfAssessment).mockResolvedValue({ papel: null } as never);
    vi.mocked(evaluationService.getMyEvaluationsSummary).mockResolvedValue(null as never);
    vi.mocked(evaluationService.listSessionPeers).mockResolvedValue(null as never);
    vi.mocked(problemService.getById).mockResolvedValue(mockProblem);
    vi.mocked(sessionService.getById).mockResolvedValue(mockSession);
    vi.mocked(sessionService.getReleases).mockResolvedValue(mockReleases);
  });

  it('renders header with session title, formatted date, problem subtitle and user initials', async () => {
    renderPage();

    expect(await screen.findByText(/Sessão 1 · 12 ago/i)).toBeInTheDocument();
    expect(screen.getByText('Problema 01 - Diagnóstico')).toBeInTheDocument();
    expect(screen.getByText('PF')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar para as sessões/i })).toHaveAttribute(
      'href',
      '/turmas/room-1/problemas/prob-1',
    );
  });

  it('renders active action links for Chamada, Avaliar alunos, and Fórmulas', async () => {
    renderPage();

    const basePath = '/turmas/room-1/problemas/prob-1/sessoes/sess-1';

    expect(await screen.findByRole('link', { name: /chamada/i })).toHaveAttribute(
      'href',
      `${basePath}/chamada`,
    );
    expect(screen.getByRole('link', { name: /avaliar alunos/i })).toHaveAttribute(
      'href',
      `${basePath}/avaliar`,
    );
    expect(screen.getByRole('link', { name: /fórmulas/i })).toHaveAttribute(
      'href',
      `${basePath}/formulas`,
    );
  });

  it('renders active link for Histórico de avaliações', async () => {
    renderPage();

    const basePath = '/turmas/room-1/problemas/prob-1/sessoes/sess-1';
    const link = await screen.findByRole('link', { name: /histórico de avaliações/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', `${basePath}/historico`);
  });

  it('renders active link for Relatório da Sessão', async () => {
    renderPage();

    const basePath = '/turmas/room-1/problemas/prob-1/sessoes/sess-1';
    const link = await screen.findByRole('link', { name: /relatório da sessão/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', `${basePath}/relatorio`);
  });

  it('navigates to the session report page when clicking the Relatório card', async () => {
    const user = userEvent.setup();
    render(
      <AuthContext.Provider
        value={{
          user: mockTeacher,
          isAuthenticated: true,
          login: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1/sessoes/sess-1']}>
          <Routes>
            <Route
              path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId"
              element={<SessionHubPage />}
            />
            <Route
              path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId/relatorio"
              element={<div>Página do Relatório da Sessão</div>}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const reportCard = await screen.findByRole('link', { name: /relatório da sessão/i });
    await user.click(reportCard);

    expect(await screen.findByText('Página do Relatório da Sessão')).toBeInTheDocument();
  });

  it('renders Relatório de Mesa above Anexos da Sessão and shows only Adicionar Documento for the tutor', async () => {
    renderPage();

    const tableReportHeading = await screen.findByRole('heading', { name: 'Relatório de Mesa' });
    const attachmentsHeading = screen.getByRole('heading', { name: 'Anexos da Sessão' });

    expect(
      Boolean(
        tableReportHeading.compareDocumentPosition(attachmentsHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Adicionar Documento/ })).toBeInTheDocument();
  });

  it('renders Autoavaliação e pares card with toggle switches', async () => {
    renderPage();

    expect(await screen.findByText('Autoavaliação e pares')).toBeInTheDocument();
    expect(screen.getByText('Autoavaliação')).toBeInTheDocument();
    expect(screen.getByText('Cada aluno avalia o próprio desempenho.')).toBeInTheDocument();
    expect(screen.getByText('Avaliação entre pares')).toBeInTheDocument();
    expect(screen.getByText('Cada aluno avalia os colegas da sessão.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Autoavaliação dos alunos' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Avaliação entre pares' })).toBeInTheDocument();
  });

  describe('when user is a student', () => {
    beforeEach(() => {
      vi.mocked(sessionService.getForMember).mockResolvedValue({
        ...mockSession,
        problemaId: 'prob-1',
        salaId: 'room-1',
        problemaTitulo: 'Problema 01 - Diagnóstico',
      });
    });

    it('shows the session header and its attachments, without the tutor actions', async () => {
      renderPage(mockStudent);

      expect(await screen.findByText(/Sessão 1 · 12 ago/i)).toBeInTheDocument();
      expect(screen.getByText('Problema 01 - Diagnóstico')).toBeInTheDocument();
      expect(await screen.findByRole('heading', { name: 'Relatório de Mesa' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Adicionar Relatório/ })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Anexos da Sessão' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Adicionar Documento/ })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Central de Avaliações' })).toBeInTheDocument();
      expect(screen.getByText('Autoavaliação')).toBeInTheDocument();
      expect(screen.getByText('Avaliar Colegas')).toBeInTheDocument();
      expect(screen.getByText('Notas e Feedbacks')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /chamada/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /relatório/i })).not.toBeInTheDocument();
      expect(screen.queryByText('Autoavaliação e pares')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Encerrar sessão' })).not.toBeInTheDocument();
      expect(sessionService.getById).not.toHaveBeenCalled();
      expect(problemService.getById).not.toHaveBeenCalled();
    });

    it('shows Adicionar Relatório for a student assigned as table secretary', async () => {
      vi.mocked(evaluationService.getSelfAssessment).mockResolvedValue({
        papel: 'SECRETARIO_MESA',
      } as never);
      renderPage(mockStudent);

      expect(
        await screen.findByRole('button', { name: /Adicionar Relatório/ }),
      ).toBeInTheDocument();
    });

    it('explains when the student cannot open the session', async () => {
      vi.mocked(sessionService.getForMember).mockRejectedValue(
        new ApiError(403, ['Você não participa desta sala.']),
      );
      renderPage(mockStudent);

      expect(await screen.findByRole('alert')).toHaveTextContent('Você não participa desta sala.');
    });
  });
});
