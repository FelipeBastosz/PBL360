import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { roomService } from '@/services/room.service';
import { problemService } from '@/services/problem.service';
import { sessionService } from '@/services/session.service';
import { feedbackService } from '@/services/feedback.service';
import { gradesService } from '@/services/grades.service';
import type { UserResponse } from '@/types/auth';
import type { GeneralFeedbackResponse, ProblemFeedbacksResponse } from '@/types/feedback';
import type { Room } from '@/types/room';
import type { Problem } from '@/types/problem';
import type { Session } from '@/types/session';
import ProblemSessionsPage from './ProblemSessionsPage';

vi.mock('@/services/room.service', () => ({
  roomService: { getById: vi.fn(), listMyRooms: vi.fn() },
}));
vi.mock('@/services/problem.service', () => ({
  problemService: { getById: vi.fn(), list: vi.fn(), listAttachments: vi.fn() },
}));
vi.mock('@/services/session.service', () => ({
  sessionService: { list: vi.fn(), listForRoom: vi.fn() },
}));
vi.mock('@/services/feedback.service', () => ({
  feedbackService: {
    getProblemFeedbacks: vi.fn(),
    getMyProblemFeedbacks: vi.fn(),
    saveGeneralFeedback: vi.fn(),
  },
}));
vi.mock('@/services/grades.service', () => ({
  gradesService: { getProblemGrades: vi.fn() },
}));

const mockNotify = vi.fn();
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: mockNotify }),
}));

const mockTeacher: UserResponse = {
  id: '1',
  nome: 'Professor Silva',
  email: 'prof@test.com',
  tipo: 'PROFESSOR',
  matricula: null,
  possuiFoto: false,
  ativo: true,
  criadoEm: '2026-01-01',
};

const mockStudent: UserResponse = {
  id: '2',
  nome: 'Aluno Ciclano',
  email: 'aluno@test.com',
  tipo: 'ALUNO',
  matricula: '123456',
  possuiFoto: false,
  ativo: true,
  criadoEm: '2026-01-01',
};

const mockRoom: Room = {
  id: 'room-1',
  nome: 'MI - Algoritmos - TP02',
  codigoDisciplina: 'EXA801',
  codigoSala: 'aB7kP2x9',
  semestre: '2026.2',
  ativo: true,
  criadoEm: '2026-01-01',
  professorResponsavelId: '1',
};

const mockProblem: Problem = {
  id: 'prob-1',
  salaId: 'room-1',
  titulo: 'Problema 01',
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

const mockSessions: Session[] = [
  {
    id: 'sess-1',
    titulo: 'Primeira sessão',
    descricao: 'Discussão do problema',
    data: '12-08-2026',
    ordem: 1,
    status: 'agendada',
  },
];

const generalFeedbackSaved = 'Excelente trabalho coletivo na investigação do problema.';

function buildGeneralFeedback(
  overrides: Partial<GeneralFeedbackResponse> = {},
): GeneralFeedbackResponse {
  return {
    id: 'fb-gen-1',
    escopo: 'PROBLEMA',
    texto: 'Feedback inicial salvo.',
    criadoEm: '2026-10-01T10:00:00Z',
    editadoEm: null,
    ...overrides,
  };
}

function mockExistingGeneralFeedback(overrides: Partial<GeneralFeedbackResponse> = {}) {
  vi.mocked(feedbackService.getProblemFeedbacks).mockResolvedValue({
    geral: buildGeneralFeedback(overrides),
    alunos: [],
  });
}

function renderWithAuth(user: UserResponse, children: ReactNode) {
  return render(
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      {children}
    </AuthContext.Provider>,
  );
}

function renderPage(user: UserResponse = mockTeacher) {
  return renderWithAuth(
    user,
    <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1']}>
      <Routes>
        <Route path="/turmas/:roomId/problemas/:problemId" element={<ProblemSessionsPage />} />
        <Route
          path="/turmas/:roomId/problemas/:problemId/feedbacks"
          element={<p>Tela de Feedbacks do Problema</p>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

function SwitchProblemButtons() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/turmas/room-1/problemas/prob-3')}>
        Ir para Problema 03
      </button>
      <button type="button" onClick={() => navigate('/turmas/room-1/problemas/prob-2')}>
        Ir para Problema 02
      </button>
    </>
  );
}

function renderWithProblemSwitcher() {
  return renderWithAuth(
    mockTeacher,
    <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1']}>
      <SwitchProblemButtons />
      <Routes>
        <Route path="/turmas/:roomId/problemas/:problemId" element={<ProblemSessionsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function arrangeProblemSwitch() {
  let resolveProb2!: (value: ProblemFeedbacksResponse) => void;
  let resolveLateProb3!: (value: ProblemFeedbacksResponse) => void;
  const feedbacksByProblem: Record<string, Promise<ProblemFeedbacksResponse>> = {
    'prob-1': Promise.resolve({
      geral: buildGeneralFeedback({ id: 'fb-prob-1', texto: 'Parecer exclusivo do Problema 01.' }),
      alunos: [],
    }),
    'prob-2': new Promise<ProblemFeedbacksResponse>((resolve) => {
      resolveProb2 = resolve;
    }),
    'prob-3': new Promise<ProblemFeedbacksResponse>((resolve) => {
      resolveLateProb3 = resolve;
    }),
  };
  vi.mocked(problemService.getById).mockImplementation(async (_roomId, problemId) => ({
    ...mockProblem,
    id: problemId,
    titulo: `Problema ${problemId}`,
  }));
  vi.mocked(feedbackService.getProblemFeedbacks).mockImplementation(
    (_roomId, problemId) => feedbacksByProblem[problemId],
  );
  renderWithProblemSwitcher();
  return { resolveProb2, resolveLateProb3 };
}

async function navigateThroughPendingProblems(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Ir para Problema 03' }));
  await user.click(screen.getByRole('button', { name: 'Ir para Problema 02' }));
}

async function openGeneralFeedbackModal(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: /feedback geral/i }));
  return screen.getByLabelText(/comentário geral/i);
}

async function clearSavedGeneralFeedback(user: UserEvent) {
  await screen.findByText('Feedback registrado');
  await user.clear(await openGeneralFeedbackModal(user));
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
}

function queryGeneralFeedbackDialog() {
  return screen.queryByRole('dialog', { name: 'Feedback Geral da Turma' });
}

describe('ProblemSessionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(roomService.getById).mockResolvedValue(mockRoom);
    vi.mocked(problemService.getById).mockResolvedValue(mockProblem);
    vi.mocked(problemService.listAttachments).mockResolvedValue([]);
    vi.mocked(sessionService.list).mockResolvedValue([]);
    vi.mocked(feedbackService.getProblemFeedbacks).mockResolvedValue({
      geral: null,
      alunos: [],
    });
  });

  describe('when user is a professor', () => {
    describe('layout', () => {
      it('shows the problem title with the room class code', async () => {
        renderPage(mockTeacher);

        expect(await screen.findByText('Problema 01')).toBeInTheDocument();
        expect(screen.getByText('TP02')).toBeInTheDocument();
      });

      it('shows the professor shortcut buttons', async () => {
        renderPage(mockTeacher);

        expect(await screen.findByRole('button', { name: /relatório final/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /fórmulas/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /feedback geral/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /relatórios de mesa/i })).toBeInTheDocument();
        expect(
          screen.queryByRole('button', { name: /notas e feedbacks/i }),
        ).not.toBeInTheDocument();
      });

      it('keeps the problem files accordion collapsed by default', async () => {
        renderPage(mockTeacher);

        const accordionBtn = await screen.findByRole('button', { name: /arquivos do problema/i });
        expect(accordionBtn).toHaveAttribute('aria-expanded', 'false');
        expect(await screen.findByText('0 arquivos')).toBeInTheDocument();
        expect(
          screen.queryByText('Nenhum arquivo publicado neste problema.'),
        ).not.toBeInTheDocument();
      });

      it('places the problem files accordion after the shortcuts above the session search', async () => {
        renderPage(mockTeacher);

        const accordionBtn = await screen.findByRole('button', { name: /arquivos do problema/i });
        const tableReportsBtn = screen.getByRole('button', { name: /relatórios de mesa/i });
        const searchInput = screen.getByLabelText('Pesquisar sessão');
        expect([
          tableReportsBtn.compareDocumentPosition(accordionBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
          accordionBtn.compareDocumentPosition(searchInput) & Node.DOCUMENT_POSITION_FOLLOWING,
        ]).toEqual([Node.DOCUMENT_POSITION_FOLLOWING, Node.DOCUMENT_POSITION_FOLLOWING]);
      });

      it('expands the problem files accordion with the add file action', async () => {
        renderPage(mockTeacher);

        const accordionBtn = await screen.findByRole('button', { name: /arquivos do problema/i });
        await screen.findByText('0 arquivos');
        await userEvent.click(accordionBtn);

        expect(accordionBtn).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Nenhum arquivo publicado neste problema.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /adicionar arquivo/i })).toBeInTheDocument();
      });

      it('shows the empty sessions message when the problem has no sessions', async () => {
        renderPage(mockTeacher);

        expect(
          await screen.findByText('Nenhuma sessão cadastrada neste problema.'),
        ).toBeInTheDocument();
      });

      it('opens the session actions menu from the floating button', async () => {
        renderPage(mockTeacher);

        const fab = await screen.findByRole('button', { name: /ações da sessão/i });
        expect(fab).toBeInTheDocument();

        await userEvent.click(fab);
        expect(screen.getByRole('button', { name: 'Criar nova sessão' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Editar uma sessão' })).toBeInTheDocument();
      });

      it('renders session cards when sessions exist', async () => {
        vi.mocked(sessionService.list).mockResolvedValue(mockSessions);
        renderPage(mockTeacher);

        expect(await screen.findByText(/Primeira sessão · 12 ago/i)).toBeInTheDocument();
        expect(screen.getByText('Discussão do problema')).toBeInTheDocument();
      });
    });

    describe('general feedback', () => {
      it('allows professor to create first general feedback without touching grades', async () => {
        const user = userEvent.setup();
        vi.mocked(feedbackService.saveGeneralFeedback).mockResolvedValue(
          buildGeneralFeedback({
            id: 'fb-gen-new',
            texto: generalFeedbackSaved,
            criadoEm: '2026-10-10T10:00:00Z',
          }),
        );

        renderPage(mockTeacher);

        const textarea = await openGeneralFeedbackModal(user);
        const dialog = screen.getByRole('dialog', { name: 'Feedback Geral da Turma' });
        await user.type(textarea, generalFeedbackSaved);
        await user.click(screen.getByRole('button', { name: 'Salvar' }));

        await waitFor(() => {
          expect(dialog).not.toBeInTheDocument();
        });
        expect(feedbackService.saveGeneralFeedback).toHaveBeenCalledWith('room-1', 'prob-1', {
          texto: generalFeedbackSaved,
        });
        expect(gradesService.getProblemGrades).not.toHaveBeenCalled();
        expect(mockNotify).toHaveBeenCalledWith({
          tone: 'success',
          message: 'Feedback geral salvo com sucesso!',
        });
        expect(screen.getByText('Feedback registrado')).toBeInTheDocument();
      });

      it('discards unsaved general feedback edits on cancel', async () => {
        const user = userEvent.setup();
        mockExistingGeneralFeedback({ editadoEm: '2026-10-02T14:00:00Z' });

        renderPage(mockTeacher);

        expect(await screen.findByText('Feedback registrado')).toBeInTheDocument();
        const textarea = await openGeneralFeedbackModal(user);
        expect(textarea).toHaveValue('Feedback inicial salvo.');

        await user.type(textarea, ' Texto que será cancelado.');
        await user.click(screen.getByRole('button', { name: 'Cancelar' }));
        expect(feedbackService.saveGeneralFeedback).not.toHaveBeenCalled();

        expect(await openGeneralFeedbackModal(user)).toHaveValue('Feedback inicial salvo.');
      });

      it('reopens the general feedback modal with the revised text after saving', async () => {
        const user = userEvent.setup();
        mockExistingGeneralFeedback({ editadoEm: '2026-10-02T14:00:00Z' });
        vi.mocked(feedbackService.saveGeneralFeedback).mockResolvedValue(
          buildGeneralFeedback({
            texto: 'Feedback revisado com sucesso.',
            editadoEm: '2026-10-03T16:00:00Z',
          }),
        );

        renderPage(mockTeacher);

        expect(await screen.findByText('Feedback registrado')).toBeInTheDocument();
        const textarea = await openGeneralFeedbackModal(user);
        await user.clear(textarea);
        await user.type(textarea, 'Feedback revisado com sucesso.');
        await user.click(screen.getByRole('button', { name: 'Salvar' }));

        await waitFor(() => {
          expect(queryGeneralFeedbackDialog()).not.toBeInTheDocument();
        });
        expect(await openGeneralFeedbackModal(user)).toHaveValue('Feedback revisado com sucesso.');
      });

      it('saves an emptied general feedback as empty text without loading grades', async () => {
        const user = userEvent.setup();
        mockExistingGeneralFeedback({ texto: 'Parecer salvo da turma.' });
        vi.mocked(feedbackService.saveGeneralFeedback).mockResolvedValue(null);

        renderPage(mockTeacher);
        await clearSavedGeneralFeedback(user);

        await waitFor(() => {
          expect(queryGeneralFeedbackDialog()).not.toBeInTheDocument();
        });
        expect(feedbackService.saveGeneralFeedback).toHaveBeenCalledWith('room-1', 'prob-1', {
          texto: '',
        });
        expect(gradesService.getProblemGrades).not.toHaveBeenCalled();
      });

      it('restores the default card subtitle after clearing the general feedback to 0 characters', async () => {
        const user = userEvent.setup();
        mockExistingGeneralFeedback({ texto: 'Parecer salvo da turma.' });
        vi.mocked(feedbackService.saveGeneralFeedback).mockResolvedValue(null);

        renderPage(mockTeacher);
        await clearSavedGeneralFeedback(user);

        await waitFor(() => {
          expect(queryGeneralFeedbackDialog()).not.toBeInTheDocument();
        });
        expect(screen.getByText('Parecer geral da turma')).toBeInTheDocument();
        expect(screen.queryByText('Feedback registrado')).not.toBeInTheDocument();
        expect(await openGeneralFeedbackModal(user)).toHaveValue('');
      });

      it('preserves typed text on save error in ProblemSessionsPage', async () => {
        const user = userEvent.setup();
        vi.mocked(feedbackService.saveGeneralFeedback).mockRejectedValue(
          new Error('Erro de conexão ao salvar feedback.'),
        );

        renderPage(mockTeacher);

        const textarea = await openGeneralFeedbackModal(user);
        await user.type(textarea, 'Rascunho importante da turma.');
        await user.click(screen.getByRole('button', { name: 'Salvar' }));

        expect(await screen.findByRole('alert')).toHaveTextContent(
          'Erro de conexão ao salvar feedback.',
        );
        expect(textarea).toHaveValue('Rascunho importante da turma.');
      });
    });

    describe('navigation between problems', () => {
      it('closes the general feedback modal when navigating to another problem', async () => {
        const user = userEvent.setup();
        arrangeProblemSwitch();

        expect(await screen.findByText('Feedback registrado')).toBeInTheDocument();
        await openGeneralFeedbackModal(user);
        expect(queryGeneralFeedbackDialog()).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Ir para Problema 03' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      it('clears the previous problem feedback immediately while the next problem loads', async () => {
        const user = userEvent.setup();
        arrangeProblemSwitch();

        expect(await screen.findByText('Feedback registrado')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Ir para Problema 03' }));
        expect(screen.queryByText('Feedback registrado')).not.toBeInTheDocument();
        expect(screen.getByText('Carregando feedback...')).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Ir para Problema 02' }));
        expect(screen.queryByText('Feedback registrado')).not.toBeInTheDocument();
        expect(screen.getByText('Carregando feedback...')).toBeInTheDocument();
      });

      it('shows the default subtitle once the current problem responds without general feedback', async () => {
        const user = userEvent.setup();
        const { resolveProb2 } = arrangeProblemSwitch();

        await screen.findByText('Feedback registrado');
        await navigateThroughPendingProblems(user);
        await act(async () => {
          resolveProb2({ geral: null, alunos: [] });
        });

        expect(await screen.findByText('Parecer geral da turma')).toBeInTheDocument();
      });

      it('ignores a late feedback response from a problem the user already left', async () => {
        const user = userEvent.setup();
        const { resolveProb2, resolveLateProb3 } = arrangeProblemSwitch();

        await screen.findByText('Feedback registrado');
        await navigateThroughPendingProblems(user);
        await act(async () => {
          resolveProb2({ geral: null, alunos: [] });
        });
        expect(await screen.findByText('Parecer geral da turma')).toBeInTheDocument();

        await act(async () => {
          resolveLateProb3({
            geral: buildGeneralFeedback({
              id: 'fb-prob-3',
              texto: 'Parecer atrasado do Problema 03.',
              criadoEm: '2026-10-03T10:00:00Z',
            }),
            alunos: [],
          });
          await Promise.resolve();
        });

        expect(screen.getByText('Parecer geral da turma')).toBeInTheDocument();
        expect(screen.queryByText('Feedback registrado')).not.toBeInTheDocument();
      });
    });
  });

  describe('when user is a student', () => {
    beforeEach(() => {
      vi.mocked(roomService.listMyRooms).mockResolvedValue([
        { salaId: 'room-1', nome: 'MI - Algoritmos - TP02', semestre: '2026.2', totalAlunos: 3 },
      ]);
      vi.mocked(problemService.list).mockResolvedValue([mockProblem]);
      vi.mocked(sessionService.listForRoom).mockResolvedValue([]);
    });

    it('shows the student shortcut buttons', async () => {
      renderPage(mockStudent);

      expect(await screen.findByText('Problema 01')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /notas e feedbacks/i })).toBeInTheDocument();
      expect(screen.getByText('Parecer geral e notas das sessões')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /relatórios de mesa/i })).toBeInTheDocument();
    });

    it('lets the student add files from the collapsed problem files accordion', async () => {
      renderPage(mockStudent);

      const accordionBtn = await screen.findByRole('button', { name: /arquivos do problema/i });
      expect(accordionBtn).toHaveAttribute('aria-expanded', 'false');
      await userEvent.click(accordionBtn);
      expect(screen.getByRole('button', { name: /adicionar arquivo/i })).toBeInTheDocument();
    });

    it('hides the professor-only actions from students', async () => {
      renderPage(mockStudent);

      expect(await screen.findByText('Problema 01')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /relatório final/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /fórmulas/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /feedback geral/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /ações da sessão/i })).not.toBeInTheDocument();
    });

    it('does not fetch problem feedbacks on load for students', async () => {
      renderPage(mockStudent);

      expect(await screen.findByText('Problema 01')).toBeInTheDocument();
      expect(feedbackService.getProblemFeedbacks).not.toHaveBeenCalled();
      expect(feedbackService.getMyProblemFeedbacks).not.toHaveBeenCalled();
    });

    it('shows the student empty sessions message without calling professor endpoints', async () => {
      renderPage(mockStudent);

      expect(
        await screen.findByText('Nenhuma sessão disponível neste problema no momento.'),
      ).toBeInTheDocument();
      expect(roomService.getById).not.toHaveBeenCalled();
      expect(problemService.getById).not.toHaveBeenCalled();
      expect(sessionService.list).not.toHaveBeenCalled();
    });

    it('navigates directly to ProblemFeedbacksPage from the student feedbacks shortcut', async () => {
      const user = userEvent.setup();
      renderPage(mockStudent);

      const feedbacksBtn = await screen.findByRole('button', { name: /notas e feedbacks/i });
      await user.click(feedbacksBtn);

      expect(await screen.findByText('Tela de Feedbacks do Problema')).toBeInTheDocument();
    });

    describe('with sessions from several problems', () => {
      beforeEach(() => {
        vi.mocked(sessionService.listForRoom).mockResolvedValue([
          {
            id: 'sess-1',
            titulo: 'Primeira sessão',
            data: '12-08-2026',
            ordem: 1,
            status: 'agendada',
            problemaId: 'prob-1',
            problemaTitulo: 'Problema 01',
          },
          {
            id: 'sess-9',
            titulo: 'Sessão de outro problema',
            data: '13-08-2026',
            ordem: 1,
            status: 'agendada',
            problemaId: 'prob-2',
            problemaTitulo: 'Problema 02',
          },
        ]);
      });

      it('lists only the sessions of the current problem through the student routes', async () => {
        renderPage(mockStudent);

        expect(await screen.findByText(/Primeira sessão · 12 ago/i)).toBeInTheDocument();
        expect(screen.getByText('TP02')).toBeInTheDocument();
        expect(screen.queryByText(/Sessão de outro problema/)).not.toBeInTheDocument();
      });

      it('loads the student session listing without professor endpoints', async () => {
        renderPage(mockStudent);

        expect(await screen.findByText(/Primeira sessão · 12 ago/i)).toBeInTheDocument();
        expect(roomService.getById).not.toHaveBeenCalled();
        expect(problemService.getById).not.toHaveBeenCalled();
        expect(sessionService.list).not.toHaveBeenCalled();
        expect(problemService.listAttachments).toHaveBeenCalledWith('room-1', 'prob-1');
      });
    });
  });
});
