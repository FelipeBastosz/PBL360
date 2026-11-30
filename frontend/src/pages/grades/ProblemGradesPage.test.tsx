import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import ProblemGradesPage from './ProblemGradesPage';
import { gradesService } from '@/services/grades.service';
import { feedbackService } from '@/services/feedback.service';
import { memberRoomService } from '@/services/memberRoom.service';
import { problemService } from '@/services/problem.service';
import type { ProblemGradesResponse } from '@/types/grades';
import type { ProblemFeedbacksResponse } from '@/types/feedback';

vi.mock('@/services/grades.service', () => ({
  gradesService: { getProblemGrades: vi.fn() },
}));

vi.mock('@/services/feedback.service', () => ({
  feedbackService: {
    getProblemFeedbacks: vi.fn(),
    saveStudentFeedback: vi.fn(),
    saveGeneralFeedback: vi.fn(),
  },
}));

vi.mock('@/services/memberRoom.service', () => ({
  memberRoomService: { room: vi.fn(), problem: vi.fn() },
}));

vi.mock('@/services/problem.service', () => ({
  problemService: { exportReport: vi.fn() },
}));

const mockNotify = vi.fn();
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: mockNotify }),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'prof-1', nome: 'Professor Silva', tipo: 'PROFESSOR', possuiFoto: false },
    isAuthenticated: true,
  }),
}));

const mockGrades: ProblemGradesResponse = {
  sessoes: [
    { id: 'sess-1', rotulo: 'S1', data: '01-10-2026' },
    { id: 'sess-2', rotulo: 'S2', data: '05-10-2026' },
    { id: 'sess-3', rotulo: 'S3', data: '10-10-2026' },
  ],
  alunos: [
    {
      alunoId: 'aluno-1',
      nome: 'Ana Silva',
      matricula: '26121190',
      sessoes: [
        { sessaoId: 'sess-1', nota: 8.5, situacao: 'AVALIADA' },
        { sessaoId: 'sess-2', nota: 9.0, situacao: 'AVALIADA' },
        { sessaoId: 'sess-3', nota: 8.2, situacao: 'AVALIADA' },
      ],
      notaFinal: 8.6,
      autoavaliacao: { nota: null, situacao: 'PENDENTE' },
      pares: { nota: null, situacao: 'PENDENTE' },
    },
    {
      alunoId: 'aluno-2',
      nome: 'Bruno Mendes',
      matricula: '26121191',
      sessoes: [
        { sessaoId: 'sess-1', nota: null, situacao: 'PENDENTE' },
        { sessaoId: 'sess-2', nota: null, situacao: 'JUSTIFICADA' },
        { sessaoId: 'sess-3', nota: 0.0, situacao: 'AUSENTE' },
      ],
      notaFinal: 7.0,
      autoavaliacao: { nota: null, situacao: 'PENDENTE' },
      pares: { nota: null, situacao: 'PENDENTE' },
    },
  ],
  mediaTurma: 7.8,
  versoesFormula: { sessao: 1, problema: 1 },
};

const mockFeedbacks: ProblemFeedbacksResponse = {
  geral: null,
  alunos: [
    { alunoId: 'aluno-1', nome: 'Ana Silva', feedback: null },
    { alunoId: 'aluno-2', nome: 'Bruno Mendes', feedback: null },
  ],
};

function renderPage(roomId = 'room-1', problemId = 'prob-1') {
  return render(
    <MemoryRouter initialEntries={[`/turmas/${roomId}/problemas/${problemId}/notas`]}>
      <Routes>
        <Route path="/turmas/:roomId/problemas/:problemId/notas" element={<ProblemGradesPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProblemGradesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(memberRoomService.room).mockResolvedValue({
      id: 'room-1',
      nome: 'MI - Algoritmos - TP02',
    });
    vi.mocked(memberRoomService.problem).mockResolvedValue({ id: 'prob-1', titulo: 'Problema 01' });
    vi.mocked(gradesService.getProblemGrades).mockResolvedValue(mockGrades);
    vi.mocked(feedbackService.getProblemFeedbacks).mockResolvedValue(mockFeedbacks);
  });

  it('loads problem data and renders grades table and export actions without general feedback edit button', async () => {
    renderPage();

    expect(await screen.findByText('Problema 01')).toBeInTheDocument();
    expect(screen.getByText('TP02')).toBeInTheDocument();
    expect(screen.getByText('Ana Silva')).toBeInTheDocument();
    expect(screen.getByText('Bruno Mendes')).toBeInTheDocument();
    expect(screen.getByText('Média da turma')).toBeInTheDocument();
    expect(screen.getByText('7,8')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar em PDF' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar em Excel' })).toBeInTheDocument();

    expect(
      screen.queryByRole('button', { name: /feedback geral da turma/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('displays existing general feedback strictly in read-only mode without altering student grades', async () => {
    vi.mocked(feedbackService.getProblemFeedbacks).mockResolvedValue({
      ...mockFeedbacks,
      geral: {
        id: 'fb-geral-1',
        escopo: 'PROBLEMA',
        texto: 'Turma demonstrou ótimo domínio dos conceitos.',
        criadoEm: '2026-10-10T10:00:00Z',
        editadoEm: '2026-10-11T14:30:00Z',
      },
    });

    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Feedback Geral da Turma' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Turma demonstrou ótimo domínio dos conceitos.')).toBeInTheDocument();
    expect(screen.getByText(/Última edição:/i)).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: /feedback geral/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /editar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(feedbackService.saveGeneralFeedback).not.toHaveBeenCalled();

    expect(screen.getByText('8,6')).toBeInTheDocument();
    expect(screen.getByText('7,0')).toBeInTheDocument();
    expect(screen.getByText('7,8')).toBeInTheDocument();
  });

  it('hides read-only general feedback block when general feedback is null while preserving grades', async () => {
    renderPage();

    expect(await screen.findByText('Ana Silva')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Feedback Geral da Turma' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('8,6')).toBeInTheDocument();
    expect(screen.getByText('7,0')).toBeInTheDocument();
    expect(screen.getByText('7,8')).toBeInTheDocument();
  });

  it('downloads PDF report when clicking "Exportar em PDF"', async () => {
    const user = userEvent.setup();
    const fakeBlob = new Blob(['pdf-content'], { type: 'application/pdf' });
    vi.mocked(problemService.exportReport).mockResolvedValue(fakeBlob);

    window.URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    window.URL.revokeObjectURL = vi.fn();

    renderPage('room-1', 'prob-1');

    const pdfBtn = await screen.findByRole('button', { name: 'Exportar em PDF' });
    expect(pdfBtn).not.toBeDisabled();

    await user.click(pdfBtn);

    const confirmBtn = await screen.findByRole('button', { name: 'Confirmar Exportação' });
    await user.click(confirmBtn);

    expect(problemService.exportReport).toHaveBeenCalledWith('room-1', 'prob-1', 'PDF', {
      ocultarNomes: false,
      mostrarPendencias: true,
      mostrarMarcacoes: true,
      mostrarFeedback: true,
    });
    expect(window.URL.createObjectURL).toHaveBeenCalledWith(fakeBlob);
  });

  it('downloads Excel report when clicking "Exportar em Excel"', async () => {
    const user = userEvent.setup();
    const fakeBlob = new Blob(['xlsx-content'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    vi.mocked(problemService.exportReport).mockResolvedValue(fakeBlob);

    window.URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    window.URL.revokeObjectURL = vi.fn();

    renderPage('room-1', 'prob-1');

    const excelBtn = await screen.findByRole('button', { name: 'Exportar em Excel' });
    expect(excelBtn).not.toBeDisabled();

    await user.click(excelBtn);

    const confirmBtn = await screen.findByRole('button', { name: 'Confirmar Exportação' });
    await user.click(confirmBtn);

    expect(problemService.exportReport).toHaveBeenCalledWith('room-1', 'prob-1', 'XLSX', {
      ocultarNomes: false,
      mostrarPendencias: true,
      mostrarMarcacoes: true,
      mostrarFeedback: true,
    });
    expect(window.URL.createObjectURL).toHaveBeenCalledWith(fakeBlob);
  });

  it('shows error toast when export fails', async () => {
    const user = userEvent.setup();
    vi.mocked(problemService.exportReport).mockRejectedValue(new Error('Erro ao gerar relatório.'));

    renderPage('room-1', 'prob-1');

    const pdfBtn = await screen.findByRole('button', { name: 'Exportar em PDF' });
    await user.click(pdfBtn);

    const confirmBtn = await screen.findByRole('button', { name: 'Confirmar Exportação' });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(mockNotify).toHaveBeenCalledWith({
        tone: 'error',
        message: 'Ocorreu um erro inesperado. Tente novamente.',
      });
    });
  });

  it('toggles name privacy between student name and registration number', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Ana Silva')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'ALUNO' })).toBeInTheDocument();

    const toggle = screen.getByRole('switch', { name: 'Ocultar nomes' });
    await user.click(toggle);

    expect(screen.getByRole('columnheader', { name: 'MATRÍCULA' })).toBeInTheDocument();
    expect(screen.getByText('26121190')).toBeInTheDocument();
    expect(screen.queryByText('Ana Silva')).not.toBeInTheDocument();
  });

  it('clears a saved student comment from the modal and preserves grades when API returns null', async () => {
    const user = userEvent.setup();
    vi.mocked(feedbackService.getProblemFeedbacks)
      .mockResolvedValueOnce({
        geral: null,
        alunos: [
          {
            alunoId: 'aluno-1',
            nome: 'Ana Silva',
            sessaoId: 'sess-1',
            feedback: {
              id: 'fb-stu-1',
              escopo: 'ALUNO',
              destinatarioId: 'aluno-1',
              sessaoId: 'sess-1',
              nota: 8.5,
              texto: 'Comentário salvo anteriormente.',
              criadoEm: '2026-10-01T10:00:00Z',
              editadoEm: null,
            },
          },
        ],
      })
      .mockResolvedValue({
        geral: null,
        alunos: [{ alunoId: 'aluno-1', nome: 'Ana Silva', sessaoId: 'sess-1', feedback: null }],
      });
    vi.mocked(feedbackService.saveStudentFeedback).mockResolvedValue(null);

    renderPage();

    const gradeCell = await screen.findByRole('button', { name: /Ana Silva.*S1/i });
    await user.click(gradeCell);

    const commentInput = screen.getByLabelText('Comentário de Feedback');
    expect(commentInput).toHaveValue('Comentário salvo anteriormente.');

    await user.clear(commentInput);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(feedbackService.saveStudentFeedback).toHaveBeenCalledWith(
      'room-1',
      'prob-1',
      'aluno-1',
      {
        escopo: 'ALUNO',
        destinatario_id: 'aluno-1',
        sessao_id: 'sess-1',
        nota: 8.5,
        texto: '',
      },
    );
    expect(screen.getByText('8,5')).toBeInTheDocument();
    expect(screen.getByText('8,6')).toBeInTheDocument();
  });
});
