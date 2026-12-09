import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ToastContext } from '@/contexts/toastContext';
import { gradesService } from '@/services/grades.service';
import { sessionService } from '@/services/session.service';
import type { UserResponse } from '@/types/auth';
import type { Session } from '@/types/session';
import type { SessionReportStudent } from '@/types/sessionReport';
import { SessionReportPage } from './SessionReportPage';
import * as sessionStudentsModule from './useSessionReportStudents';

vi.mock('@/services/session.service', () => ({
  sessionService: {
    getById: vi.fn(),
    exportSessionReport: vi.fn(),
  },
}));

vi.mock('@/services/grades.service', () => ({
  gradesService: {
    getProblemGrades: vi.fn(),
  },
}));

const mockNotify = vi.fn();
const mockCreateObjectURL = vi.fn();
const mockRevokeObjectURL = vi.fn();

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

const mockSession: Session = {
  id: 'sess-1',
  titulo: 'Sessão 1 - Abertura',
  descricao: 'Primeiro encontro tutorial',
  data: '01-10-2026',
  ordem: 1,
  status: 'agendada',
};

const mockStudents: SessionReportStudent[] = [
  {
    id: 'student-1',
    nome: 'Ana Souza',
    matricula: '20240001',
    notaFinal: 6.5,
  },
  {
    id: 'student-2',
    nome: 'João Silva',
    matricula: '20240002',
    notaFinal: 8.0,
  },
  {
    id: 'student-3',
    nome: 'Carlos Lima',
    matricula: '20240003',
    notaFinal: null,
  },
];

function presentTexts(texts: string[]) {
  return texts.filter((text) => screen.queryByText(text) !== null);
}

function renderPage(
  initialEntry = '/turmas/room-1/problemas/prob-1/sessoes/sess-1/relatorio',
  students?: SessionReportStudent[],
) {
  return render(
    <AuthContext.Provider
      value={{
        user: mockTeacher,
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      <ToastContext.Provider value={{ notify: mockNotify }}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route
              path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId/relatorio"
              element={<SessionReportPage students={students} />}
            />
          </Routes>
        </MemoryRouter>
      </ToastContext.Provider>
    </AuthContext.Provider>,
  );
}

describe('SessionReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(sessionService.getById).mockResolvedValue(mockSession);
    vi.mocked(gradesService.getProblemGrades).mockResolvedValue({
      sessoes: [{ id: 'sess-1' }],
      alunos: [],
      mediaTurma: null,
      versoesFormula: { sessao: null, problema: null },
    });
    mockCreateObjectURL.mockReturnValue('blob:http://localhost/test-blob');
    window.URL.createObjectURL = mockCreateObjectURL;
    window.URL.revokeObjectURL = mockRevokeObjectURL;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Cabeçalho', () => {
    it('renders the fixed report title with the session subtitle in AppHeader', async () => {
      renderPage();

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'Relatório da Sessão',
        }),
      ).toBeInTheDocument();
      expect(screen.getByText('Sessão 1 - Abertura')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /voltar para a sessão/i })).toHaveAttribute(
        'href',
        '/turmas/room-1/problemas/prob-1/sessoes/sess-1',
      );
    });

    it('renders session subtitle from location state immediately', async () => {
      render(
        <AuthContext.Provider
          value={{
            user: mockTeacher,
            isAuthenticated: true,
            login: vi.fn(),
            logout: vi.fn(),
          }}
        >
          <ToastContext.Provider value={{ notify: mockNotify }}>
            <MemoryRouter
              initialEntries={[
                {
                  pathname: '/turmas/room-1/problemas/prob-1/sessoes/sess-1/relatorio',
                  state: { sessionTitle: 'Sessão 1 - Abertura' },
                },
              ]}
            >
              <Routes>
                <Route
                  path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId/relatorio"
                  element={<SessionReportPage />}
                />
              </Routes>
            </MemoryRouter>
          </ToastContext.Provider>
        </AuthContext.Provider>,
      );

      expect(screen.getByText('Sessão 1 - Abertura')).toBeInTheDocument();
      await screen.findByRole('heading', { level: 1, name: 'Relatório da Sessão' });
    });
  });

  describe('Tabela de Notas', () => {
    it('renders the initial grade table with the student names', async () => {
      renderPage(undefined, mockStudents);

      expect(await screen.findByText('Sessão 1 - Abertura')).toBeInTheDocument();
      const expected = [
        'ALUNO',
        'NOTA FINAL',
        'Ocultar nomes',
        'Ana Souza',
        'João Silva',
        'Carlos Lima',
      ];
      expect(presentTexts(expected)).toEqual(expected);
    });

    it('toggles name masking to matricula when clicking Ocultar nomes switch', async () => {
      const user = userEvent.setup();
      renderPage(undefined, mockStudents);

      expect(await screen.findByText('Sessão 1 - Abertura')).toBeInTheDocument();
      const toggle = screen.getByRole('switch', { name: /ocultar nomes/i });
      await user.click(toggle);

      const shown = ['MATRÍCULA', '20240001', '20240002', '20240003'];
      expect(presentTexts(shown)).toEqual(shown);
      expect(presentTexts(['ALUNO', 'Ana Souza', 'João Silva', 'Carlos Lima'])).toEqual([]);
    });

    it('applies the danger color to grades below 7.0', async () => {
      renderPage(undefined, mockStudents);

      expect(await screen.findByText('6,5')).toHaveClass('text-danger');
    });

    it('applies the success color to grades of 7.0 or more', async () => {
      renderPage(undefined, mockStudents);

      expect(await screen.findByText('8,0')).toHaveClass('text-success');
    });

    it('applies only the neutral color to a missing grade', async () => {
      renderPage(undefined, mockStudents);

      const nullGradeCell = await screen.findByText('—');
      expect(nullGradeCell).toHaveClass('text-ink');
      expect(nullGradeCell).not.toHaveClass('text-danger');
      expect(nullGradeCell).not.toHaveClass('text-success');
    });

    it('renders the class average in the footer ignoring missing grades', async () => {
      renderPage(undefined, mockStudents);

      expect(await screen.findByText('Média da turma')).toBeInTheDocument();
      const avgCell = screen.getByText('7,3');
      expect(avgCell).toHaveClass('text-ink', 'font-bold');
      expect(avgCell).not.toHaveClass('text-success');
      expect(avgCell).not.toHaveClass('text-danger');
    });

    it('maps the session students fetched from the API when no students prop is given', async () => {
      vi.mocked(gradesService.getProblemGrades).mockResolvedValue({
        sessoes: [{ id: 'sess-1' }],
        alunos: [
          {
            alunoId: 'aluno-real-1',
            nome: 'Beatriz Santos',
            matricula: '20241010',
            sessoes: [{ sessaoId: 'sess-1', nota: 8.5, situacao: 'AVALIADA' }],
            notaFinal: 8.5,
            autoavaliacao: { nota: null, situacao: 'PENDENTE' },
            pares: { nota: null, situacao: 'PENDENTE' },
          },
          {
            alunoId: 'aluno-real-2',
            nome: 'Daniel Costa',
            matricula: '20241020',
            sessoes: [{ sessaoId: 'sess-1', nota: null, situacao: 'PENDENTE' }],
            notaFinal: null,
            autoavaliacao: { nota: null, situacao: 'PENDENTE' },
            pares: { nota: null, situacao: 'PENDENTE' },
          },
        ],
        mediaTurma: 8.5,
        versoesFormula: { sessao: null, problema: null },
      });

      renderPage();

      expect(await screen.findByText('Beatriz Santos')).toBeInTheDocument();
      const gradeCells = screen.getAllByText('8,5');
      expect(gradeCells).toHaveLength(2);
      expect(gradeCells[0]).toHaveClass('text-success');
      expect(gradeCells[1]).toHaveClass('text-ink');
      expect(screen.getByText('—')).toBeInTheDocument();
    });
  });

  describe('Exportação de Relatório', () => {
    it('opens the PDF export config modal without exporting yet', async () => {
      const user = userEvent.setup();

      renderPage(undefined, mockStudents);
      await user.click(await screen.findByRole('button', { name: /exportar em pdf/i }));

      expect(
        screen.getByRole('heading', { level: 2, name: 'Exportar em PDF' }),
      ).toBeInTheDocument();
      expect(sessionService.exportSessionReport).not.toHaveBeenCalled();
    });

    it('downloads the PDF report once the export is confirmed', async () => {
      const user = userEvent.setup();
      const mockBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
      vi.mocked(sessionService.exportSessionReport).mockResolvedValue(mockBlob);

      renderPage(undefined, mockStudents);
      await user.click(await screen.findByRole('button', { name: /exportar em pdf/i }));
      await user.click(screen.getByRole('button', { name: 'Confirmar Exportação' }));

      expect(vi.mocked(sessionService.exportSessionReport).mock.calls).toEqual([
        ['sess-1', 'PDF', { ocultarNome: false, mostrarFeedBack: true, mostrarMarcacoes: true }],
      ]);
      expect(mockCreateObjectURL.mock.calls).toEqual([[mockBlob]]);
      expect(mockRevokeObjectURL.mock.calls).toEqual([['blob:http://localhost/test-blob']]);
    });

    it('downloads Excel report with custom privacy options when configured in modal', async () => {
      const user = userEvent.setup();
      const mockBlob = new Blob(['mock-xlsx-data'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      vi.mocked(sessionService.exportSessionReport).mockResolvedValue(mockBlob);

      renderPage(undefined, mockStudents);
      expect(await screen.findByText('Sessão 1 - Abertura')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /exportar em excel/i }));

      expect(
        screen.getByRole('heading', { level: 2, name: 'Exportar em XLSX' }),
      ).toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: 'Apenas Matrícula' }));
      await user.click(screen.getByRole('switch', { name: 'Feedbacks individuais' }));
      await user.click(screen.getByRole('button', { name: 'Confirmar Exportação' }));

      expect(sessionService.exportSessionReport).toHaveBeenCalledWith('sess-1', 'XLSX', {
        ocultarNome: true,
        mostrarFeedBack: false,
        mostrarMarcacoes: true,
      });
      expect(mockCreateObjectURL).toHaveBeenCalledWith(mockBlob);
      expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/test-blob');
    });

    it('notifies the error message read from the blob when the export fails', async () => {
      const user = userEvent.setup();
      const errorBlob = new Blob([JSON.stringify({ message: 'Erro ao gerar relatório' })], {
        type: 'application/json',
      });
      const errorResponse = {
        response: {
          data: errorBlob,
          status: 400,
        },
      };
      vi.mocked(sessionService.exportSessionReport).mockRejectedValue(errorResponse);

      renderPage(undefined, mockStudents);
      expect(await screen.findByText('Sessão 1 - Abertura')).toBeInTheDocument();

      const pdfButton = screen.getByRole('button', { name: /exportar em pdf/i });
      await user.click(pdfButton);

      await user.click(screen.getByRole('button', { name: 'Confirmar Exportação' }));

      expect(sessionService.exportSessionReport).toHaveBeenCalledWith('sess-1', 'PDF', {
        ocultarNome: false,
        mostrarFeedBack: true,
        mostrarMarcacoes: true,
      });
      expect(mockCreateObjectURL).not.toHaveBeenCalled();
      expect(mockNotify).toHaveBeenCalledWith({
        tone: 'error',
        message: 'Erro ao gerar relatório',
      });
    });
  });

  describe('Empty State', () => {
    it('renders the empty state messages when the session has no students', async () => {
      vi.spyOn(sessionStudentsModule, 'useSessionReportStudents').mockReturnValue({
        students: [],
        isLoading: false,
      });

      renderPage();

      expect(await screen.findByText('Sessão 1 - Abertura')).toBeInTheDocument();
      expect(screen.getByText('Não há alunos vinculados a esta sessão.')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Assim que novos alunos entrarem na turma, as notas consolidadas aparecerão aqui.',
        ),
      ).toBeInTheDocument();
    });

    it('hides the grade table when the session has no students', async () => {
      vi.spyOn(sessionStudentsModule, 'useSessionReportStudents').mockReturnValue({
        students: [],
        isLoading: false,
      });

      renderPage();

      expect(await screen.findByText('Sessão 1 - Abertura')).toBeInTheDocument();
      expect(screen.queryByRole('switch', { name: /ocultar nomes/i })).not.toBeInTheDocument();
      expect(
        presentTexts(['Ocultar nomes', 'ALUNO', 'MATRÍCULA', 'NOTA FINAL', 'Média da turma']),
      ).toEqual([]);
    });

    it('hides the export actions when the session has no students', async () => {
      vi.spyOn(sessionStudentsModule, 'useSessionReportStudents').mockReturnValue({
        students: [],
        isLoading: false,
      });

      renderPage();

      expect(await screen.findByText('Sessão 1 - Abertura')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /exportar em pdf/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /exportar em excel/i })).not.toBeInTheDocument();
    });
  });
});
