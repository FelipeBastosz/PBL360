import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ApiError } from '@/services/apiError';
import { problemService } from '@/services/problem.service';
import { roomService } from '@/services/room.service';
import { sessionService } from '@/services/session.service';
import type { UserResponse } from '@/types/auth';
import type { Problem } from '@/types/problem';
import type { Room } from '@/types/room';
import type { ProblemTableReport, Session } from '@/types/session';
import type * as DownloadModule from '@/utils/download';
import { triggerBlobDownload } from '@/utils/download';
import ProblemTableReportsPage from './ProblemTableReportsPage';

const mockNotify = vi.fn();

vi.mock('@/services/room.service', () => ({
  roomService: { getById: vi.fn(), listMyRooms: vi.fn() },
}));
vi.mock('@/services/problem.service', () => ({
  problemService: { getById: vi.fn(), list: vi.fn() },
}));
vi.mock('@/services/session.service', () => ({
  sessionService: {
    list: vi.fn(),
    listForRoom: vi.fn(),
    listAttachments: vi.fn(),
    listProblemTableReports: vi.fn(),
    downloadAttachment: vi.fn(),
  },
}));
vi.mock('@/utils/download', async (importOriginal) => {
  const actual = await importOriginal<typeof DownloadModule>();
  return {
    ...actual,
    triggerBlobDownload: vi.fn(),
  };
});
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

const sessionTwo: Session = {
  id: 'sess-2',
  titulo: 'Segunda sessão',
  descricao: null,
  data: '19-08-2026',
  ordem: 2,
  status: 'agendada',
};

const sessionOne: Session = {
  id: 'sess-1',
  titulo: 'Primeira sessão',
  descricao: null,
  data: '12-08-2026',
  ordem: 1,
  status: 'agendada',
};

const tableReport: ProblemTableReport = {
  id: 'att-1',
  nomeArquivo: 'Relatorio_Mesa_S1.pdf',
  tipo: 'application/pdf',
  tamanho: 1024,
  categoria: 'RELATORIO_MESA',
  enviadoPor: { id: '2', nome: 'Ana Souza' },
  enviadoEm: '2026-08-12T10:00:00.000Z',
  sessao: {
    id: 'sess-1',
    titulo: 'Primeira sessão',
    data: '12-08-2026',
    ordem: 1,
  },
  urlDownload: '/sessoes/sess-1/anexos/att-1',
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderPage(user: UserResponse = mockTeacher) {
  return render(
    <AuthContext.Provider value={{ user, isAuthenticated: true, login: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1/relatorios-mesa']}>
        <Routes>
          <Route
            path="/turmas/:roomId/problemas/:problemId/relatorios-mesa"
            element={
              <>
                <Link to="/turmas/room-1/problemas/prob-2/relatorios-mesa">Trocar problema</Link>
                <ProblemTableReportsPage />
              </>
            }
          />
          <Route
            path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId"
            element={<p>Hub da Sessão</p>}
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function arrangeSameDateSessions() {
  const sameDateOrderTwo: Session = {
    id: 'sess-b',
    titulo: 'Sessão B',
    descricao: null,
    data: '12-08-2026',
    ordem: 2,
    status: 'agendada',
  };
  const sameDateOrderOne: Session = {
    id: 'sess-a',
    titulo: 'Sessão A',
    descricao: null,
    data: '12-08-2026',
    ordem: 1,
    status: 'agendada',
  };
  const sessionA = { id: 'sess-a', titulo: 'Sessão A', data: '12-08-2026', ordem: 1 };
  vi.mocked(sessionService.list).mockResolvedValue([sameDateOrderTwo, sameDateOrderOne]);
  vi.mocked(sessionService.listProblemTableReports).mockResolvedValue([
    { ...tableReport, sessao: sessionA },
    { ...tableReport, id: 'att-2', nomeArquivo: 'Relatorio_Mesa_S1_Parte2.pdf', sessao: sessionA },
  ]);
}

function renderErroredProblem() {
  const pendingProb2 = deferred<ProblemTableReport[]>();
  vi.mocked(sessionService.listProblemTableReports)
    .mockRejectedValueOnce(new ApiError(500, ['Erro no problema 1']))
    .mockReturnValueOnce(pendingProb2.promise);
  renderPage(mockTeacher);
  return pendingProb2;
}

async function switchToSecondProblem() {
  vi.mocked(problemService.getById).mockResolvedValueOnce({
    ...mockProblem,
    id: 'prob-2',
    titulo: 'Problema 02',
  });
  await userEvent.click(screen.getByRole('link', { name: 'Trocar problema' }));
}

function setVisibilityState(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

function dispatchVisibilityChange(state: DocumentVisibilityState) {
  setVisibilityState(state);
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

async function findDownloadButton() {
  return screen.findByRole('button', { name: /baixar relatorio_mesa_s1\.pdf/i });
}

describe('ProblemTableReportsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(roomService.getById).mockResolvedValue(mockRoom);
    vi.mocked(problemService.getById).mockResolvedValue(mockProblem);
    vi.mocked(sessionService.list).mockResolvedValue([sessionTwo, sessionOne]);
    vi.mocked(sessionService.listProblemTableReports).mockResolvedValue([tableReport]);
  });

  afterEach(() => {
    delete (document as { visibilityState?: DocumentVisibilityState }).visibilityState;
  });

  describe('listing', () => {
    it('groups table reports by session chronologically with an empty state per session', async () => {
      renderPage(mockTeacher);

      const headings = await screen.findAllByRole('heading', { level: 2 });
      expect(headings.map((h) => h.textContent)).toEqual([
        'Primeira sessão · 12 ago',
        'Segunda sessão · 19 ago',
      ]);
      expect(screen.getByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(
        screen.getByText('Nenhum relatório de mesa anexado nesta sessão.'),
      ).toBeInTheDocument();
    });

    it('fetches consolidated table reports from backend instead of per-session attachments', async () => {
      renderPage(mockTeacher);

      expect(await screen.findByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(sessionService.listProblemTableReports).toHaveBeenCalledWith('room-1', 'prob-1');
      expect(sessionService.listAttachments).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /excluir/i })).not.toBeInTheDocument();
    });

    it('works for students using student routes with the consolidated table reports endpoint', async () => {
      vi.mocked(roomService.listMyRooms).mockResolvedValue([
        { salaId: 'room-1', nome: 'MI - Algoritmos - TP02', semestre: '2026.2', totalAlunos: 3 },
      ]);
      vi.mocked(problemService.list).mockResolvedValue([mockProblem]);
      vi.mocked(sessionService.listForRoom).mockResolvedValue([
        { ...sessionTwo, problemaId: 'prob-1', problemaTitulo: 'Problema 01' },
        { ...sessionOne, problemaId: 'prob-1', problemaTitulo: 'Problema 01' },
      ]);

      renderPage(mockStudent);

      const headings = await screen.findAllByRole('heading', { level: 2 });
      expect(headings.map((h) => h.textContent)).toEqual([
        'Primeira sessão · 12 ago',
        'Segunda sessão · 19 ago',
      ]);
      expect(screen.getByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(sessionService.listProblemTableReports).toHaveBeenCalledWith('room-1', 'prob-1');
      expect(sessionService.list).not.toHaveBeenCalled();
      expect(sessionService.listAttachments).not.toHaveBeenCalled();
    });

    it('shows general empty state when the problem has no sessions', async () => {
      vi.mocked(sessionService.list).mockResolvedValue([]);
      vi.mocked(sessionService.listProblemTableReports).mockResolvedValue([]);

      renderPage(mockTeacher);

      expect(
        await screen.findByText('Nenhuma sessão cadastrada neste problema.'),
      ).toBeInTheDocument();
    });

    it('breaks session date ties by ordem', async () => {
      arrangeSameDateSessions();

      renderPage(mockTeacher);

      const headings = await screen.findAllByRole('heading', { level: 2 });
      expect(headings.map((h) => h.textContent)).toEqual([
        'Sessão A · 12 ago',
        'Sessão B · 12 ago',
      ]);
    });

    it('groups multiple reports in the same session', async () => {
      arrangeSameDateSessions();

      renderPage(mockTeacher);

      const sectionA = await screen.findByRole('region', { name: /sessão a/i });
      expect(within(sectionA).getByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(within(sectionA).getByText('Relatorio_Mesa_S1_Parte2.pdf')).toBeInTheDocument();
    });
  });

  describe('loading states', () => {
    it('replaces the loading spinner with the reports once they resolve', async () => {
      const pendingReports = deferred<ProblemTableReport[]>();
      vi.mocked(sessionService.listProblemTableReports).mockReturnValueOnce(pendingReports.promise);

      renderPage(mockTeacher);

      expect(
        screen.getByRole('status', { name: /carregando relatórios de mesa/i }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      pendingReports.resolve([tableReport]);

      expect(await screen.findByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(
        screen.queryByRole('status', { name: /carregando relatórios de mesa/i }),
      ).not.toBeInTheDocument();
    });

    it('recovers from a load error through the retry button', async () => {
      const user = userEvent.setup();
      vi.mocked(sessionService.listProblemTableReports)
        .mockRejectedValueOnce(new ApiError(500, ['Falha ao consultar relatórios']))
        .mockResolvedValueOnce([tableReport]);

      renderPage(mockTeacher);

      expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao consultar relatórios');
      await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

      expect(await screen.findByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(sessionService.listProblemTableReports).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('switching problems', () => {
    it('clears the previous error immediately when switching problemId', async () => {
      renderErroredProblem();

      expect(await screen.findByRole('alert')).toHaveTextContent('Erro no problema 1');
      await switchToSecondProblem();
      expect(
        screen.getByRole('status', { name: /carregando relatórios de mesa/i }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByText(/Problema 01/)).not.toBeInTheDocument();
    });

    it('shows the next problem reports after switching away from an errored problem', async () => {
      const pendingProb2 = renderErroredProblem();
      expect(await screen.findByRole('alert')).toHaveTextContent('Erro no problema 1');
      await switchToSecondProblem();

      pendingProb2.resolve([{ ...tableReport, id: 'att-2', nomeArquivo: 'Relatorio_Prob2.pdf' }]);

      expect(await screen.findByText('Relatorio_Prob2.pdf')).toBeInTheDocument();
      expect(screen.getByText(/Problema 02/)).toBeInTheDocument();
    });

    it('does not leak previous loaded subtitle when navigating to another problem', async () => {
      const user = userEvent.setup();
      const pendingProb2 = deferred<ProblemTableReport[]>();

      renderPage(mockTeacher);

      expect(await screen.findByText(/Problema 01/)).toBeInTheDocument();

      vi.mocked(problemService.getById).mockResolvedValueOnce({
        ...mockProblem,
        id: 'prob-2',
        titulo: 'Problema 02',
      });
      vi.mocked(sessionService.listProblemTableReports).mockReturnValueOnce(pendingProb2.promise);

      await user.click(screen.getByRole('link', { name: 'Trocar problema' }));

      expect(screen.queryByText(/Problema 01/)).not.toBeInTheDocument();
      expect(screen.queryByText('Relatorio_Mesa_S1.pdf')).not.toBeInTheDocument();

      pendingProb2.resolve([]);
      expect(await screen.findByText(/Problema 02/)).toBeInTheDocument();
    });
  });

  describe('downloads', () => {
    it('downloads a table report blob with its file name', async () => {
      const user = userEvent.setup();
      const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
      vi.mocked(sessionService.downloadAttachment).mockResolvedValue(blob);

      renderPage(mockTeacher);

      await user.click(await findDownloadButton());

      expect(vi.mocked(sessionService.downloadAttachment).mock.calls).toEqual([
        ['sess-1', 'att-1'],
      ]);
      expect(vi.mocked(triggerBlobDownload).mock.calls).toEqual([[blob, 'Relatorio_Mesa_S1.pdf']]);
    });

    it('links each session group directly to the session hub', async () => {
      const user = userEvent.setup();

      renderPage(mockTeacher);

      const firstSection = await screen.findByRole('region', { name: /primeira sessão/i });
      const sessionLink = within(firstSection).getByRole('link', { name: /abrir sessão/i });
      expect(sessionLink).toHaveAttribute('href', '/turmas/room-1/problemas/prob-1/sessoes/sess-1');

      await user.click(sessionLink);
      expect(await screen.findByText('Hub da Sessão')).toBeInTheDocument();
    });

    it('prevents duplicate download clicks while downloading', async () => {
      const user = userEvent.setup();
      const pendingDownload = deferred<Blob>();
      vi.mocked(sessionService.downloadAttachment).mockReturnValueOnce(pendingDownload.promise);

      renderPage(mockTeacher);

      const downloadButton = await findDownloadButton();
      await user.click(downloadButton);
      expect(downloadButton).toBeDisabled();
      expect(downloadButton).toHaveAttribute('aria-busy', 'true');
      await user.click(downloadButton);
      expect(sessionService.downloadAttachment).toHaveBeenCalledTimes(1);

      pendingDownload.resolve(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
      await waitFor(() => expect(downloadButton).not.toBeDisabled());
      expect(triggerBlobDownload).toHaveBeenCalledTimes(1);
    });

    it('notifies the Blob error message when the download fails', async () => {
      const user = userEvent.setup();
      const errorBlob = new Blob([JSON.stringify({ message: 'Arquivo indisponível.' })], {
        type: 'application/json',
      });
      vi.mocked(sessionService.downloadAttachment).mockRejectedValueOnce({
        response: { data: errorBlob },
      });

      renderPage(mockTeacher);

      const downloadButton = await findDownloadButton();
      await user.click(downloadButton);
      await waitFor(() =>
        expect(mockNotify).toHaveBeenCalledWith({
          tone: 'error',
          message: 'Arquivo indisponível.',
        }),
      );
      expect(downloadButton).not.toBeDisabled();
    });
  });

  describe('silent revalidation', () => {
    it('silently revalidates when window receives focus', async () => {
      renderPage(mockTeacher);
      expect(await screen.findByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(sessionService.listProblemTableReports).toHaveBeenCalledTimes(1);

      vi.mocked(sessionService.listProblemTableReports).mockResolvedValueOnce([
        tableReport,
        { ...tableReport, id: 'att-2', nomeArquivo: 'Relatorio_Focus.pdf' },
      ]);
      act(() => {
        window.dispatchEvent(new Event('focus'));
      });

      expect(await screen.findByText('Relatorio_Focus.pdf')).toBeInTheDocument();
      expect(screen.getByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      expect(sessionService.listProblemTableReports).toHaveBeenCalledTimes(2);
    });

    it('skips revalidation while the document is hidden', async () => {
      renderPage(mockTeacher);
      expect(await screen.findByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();

      dispatchVisibilityChange('hidden');

      expect(sessionService.listProblemTableReports).toHaveBeenCalledTimes(1);
    });

    it('silently revalidates when document becomes visible after being hidden', async () => {
      renderPage(mockTeacher);
      expect(await screen.findByText('Relatorio_Mesa_S1.pdf')).toBeInTheDocument();
      dispatchVisibilityChange('hidden');

      vi.mocked(sessionService.listProblemTableReports).mockResolvedValueOnce([
        tableReport,
        { ...tableReport, id: 'att-3', nomeArquivo: 'Relatorio_Visible.pdf' },
      ]);
      dispatchVisibilityChange('visible');

      expect(await screen.findByText('Relatorio_Visible.pdf')).toBeInTheDocument();
      expect(sessionService.listProblemTableReports).toHaveBeenCalledTimes(2);
    });
  });
});
