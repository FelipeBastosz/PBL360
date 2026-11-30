import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluationService } from '@/services/evaluation.service';
import { ApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import { planningPokerService } from '@/services/planningPoker.service';
import type { TutorEvaluationData } from '@/types/evaluation';
import { StudentEvaluationPage } from './StudentEvaluationPage';

vi.mock('@/services/evaluation.service');
vi.mock('@/services/observation.service');
vi.mock('@/services/planningPoker.service', () => ({
  planningPokerService: {
    getAvailability: vi.fn().mockResolvedValue({
      disponivel: true,
      motivo: null,
      presentes: 2,
      pokerAbertoId: null,
    }),
  },
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { nome: 'Professor Silva', tipo: 'PROFESSOR' } }),
}));

const mockNotify = vi.fn();
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: mockNotify }),
}));

const mockEvalData: TutorEvaluationData = {
  status: 'PENDENTE',
  enviadaEm: null,
  notaSessao: null,
  criterios: [
    { id: 'crit-1', nome: 'Seguimento', peso: 3.0, ordem: 1 },
    { id: 'crit-2', nome: 'Participação', peso: 3.5, ordem: 2 },
  ],
  itens: [
    { criterioId: 'crit-1', nota: 8 },
    { criterioId: 'crit-2', nota: 6 },
  ],
};

describe('StudentEvaluationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(planningPokerService.getAvailability).mockResolvedValue({
      disponivel: true,
      motivo: null,
      presentes: 2,
      pokerAbertoId: null,
    });
    vi.mocked(evaluationService.getEvaluation).mockResolvedValue(mockEvalData);
    vi.mocked(evaluationService.getFeedback).mockResolvedValue(null);
    vi.mocked(observationService.listTags).mockResolvedValue([]);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [],
      contagem: {},
    });
  });

  function renderPage() {
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/sessoes/sess-1/avaliacao/st-1', state: { studentName: 'Ana Souza' } },
        ]}
      >
        <Routes>
          <Route
            path="/sessoes/:sessionId/avaliacao/:studentId"
            element={<StudentEvaluationPage />}
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('renders student criteria, weights, and calculates final session grade', async () => {
    renderPage();

    expect(await screen.findByText('Notas do aluno: Ana Souza')).toBeInTheDocument();
    expect(screen.getByText('Seguimento')).toBeInTheDocument();
    expect(screen.getByText('Peso 3,0')).toBeInTheDocument();

    const segInput = screen.getByLabelText('Nota de Seguimento');
    expect(segInput).toHaveValue('8,0');

    const partInput = screen.getByLabelText('Nota de Participação');
    expect(partInput).toHaveValue('6,0');

    expect(screen.getByText('Nota final da sessão')).toBeInTheDocument();
    expect(screen.getByText('6,9')).toBeInTheDocument();
  });

  it('shows the grade typed by the tutor with a comma', async () => {
    renderPage();

    const input = await screen.findByRole('textbox', { name: 'Nota de Seguimento' });
    expect(input).toHaveValue('8,0');

    await userEvent.clear(input);
    await userEvent.type(input, '7,5');
    await userEvent.tab();
    expect(input).toHaveValue('7,5');

    await userEvent.clear(input);
    await userEvent.type(input, '6.25');
    await userEvent.tab();
    expect(input).toHaveValue('6,3');
  });

  it('increments score, saves draft, and respects boundaries', async () => {
    vi.mocked(evaluationService.saveEvaluation).mockResolvedValue(mockEvalData);
    renderPage();

    await waitFor(() => {
      expect(screen.getByLabelText('Nota de Seguimento')).toBeInTheDocument();
    });

    const incBtn = screen.getByRole('button', { name: 'Aumentar nota de Seguimento' });
    await userEvent.click(incBtn);

    expect(screen.getByLabelText('Nota de Seguimento')).toHaveValue('9,0');

    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

    expect(evaluationService.saveEvaluation).toHaveBeenCalledWith('sess-1', 'st-1', {
      itens: [
        { criterioId: 'crit-1', nota: 9 },
        { criterioId: 'crit-2', nota: 6 },
      ],
      enviar: false,
      justificativa: undefined,
      notaCargo: null,
    });
    expect(evaluationService.saveFeedback).toHaveBeenCalledWith('sess-1', 'st-1', '');
  });

  it('sends explicit empty feedback when whitespace-only or cleared, and saves trimmed non-empty feedback', async () => {
    vi.mocked(evaluationService.saveEvaluation).mockResolvedValue(mockEvalData);
    vi.mocked(evaluationService.saveFeedback).mockResolvedValue(null);
    renderPage();

    const textarea = await screen.findByPlaceholderText(
      'Escreva aqui um feedback para o(a) aluno(a)...',
    );
    await userEvent.type(textarea, '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação e feedback' }));

    await waitFor(() => {
      expect(evaluationService.saveEvaluation).toHaveBeenCalledTimes(1);
      expect(evaluationService.saveFeedback).toHaveBeenCalledWith('sess-1', 'st-1', '');
    });

    await userEvent.clear(textarea);
    await userEvent.type(textarea, '  Boa participação.  ');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação e feedback' }));

    await waitFor(() => {
      expect(evaluationService.saveFeedback).toHaveBeenCalledWith(
        'sess-1',
        'st-1',
        'Boa participação.',
      );
    });
  });

  it('clears previously saved session feedback on save, preserves grades, and stays empty on reopen', async () => {
    vi.mocked(evaluationService.getFeedback).mockResolvedValueOnce({
      id: 'fb-1',
      texto: 'Feedback anterior que será apagado.',
      criadoEm: '2026-10-10T10:00:00Z',
    });
    vi.mocked(evaluationService.saveEvaluation).mockResolvedValue(mockEvalData);
    vi.mocked(evaluationService.saveFeedback).mockResolvedValue(null);

    const { unmount } = render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/sessoes/sess-1/avaliacao/st-1', state: { studentName: 'Ana Souza' } },
        ]}
      >
        <Routes>
          <Route
            path="/sessoes/:sessionId/avaliacao/:studentId"
            element={<StudentEvaluationPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    const textarea = await screen.findByPlaceholderText(
      'Escreva aqui um feedback para o(a) aluno(a)...',
    );
    expect(textarea).toHaveValue('Feedback anterior que será apagado.');

    await userEvent.clear(textarea);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

    await waitFor(() => {
      expect(evaluationService.saveEvaluation).toHaveBeenCalledWith('sess-1', 'st-1', {
        itens: [
          { criterioId: 'crit-1', nota: 8 },
          { criterioId: 'crit-2', nota: 6 },
        ],
        enviar: false,
        justificativa: undefined,
        notaCargo: null,
      });
      expect(evaluationService.saveFeedback).toHaveBeenCalledWith('sess-1', 'st-1', '');
    });

    unmount();
    vi.mocked(evaluationService.getFeedback).mockResolvedValueOnce(null);
    renderPage();

    const reopenedTextarea = await screen.findByPlaceholderText(
      'Escreva aqui um feedback para o(a) aluno(a)...',
    );
    expect(reopenedTextarea).toHaveValue('');
    expect(screen.getByLabelText('Nota de Seguimento')).toHaveValue('8,0');
    expect(screen.getByLabelText('Nota de Participação')).toHaveValue('6,0');
  });

  it('blocks saving and disables action buttons when feedback exceeds 2000 characters', async () => {
    vi.mocked(evaluationService.saveEvaluation).mockResolvedValue(mockEvalData);
    renderPage();

    const textarea = await screen.findByPlaceholderText(
      'Escreva aqui um feedback para o(a) aluno(a)...',
    );
    fireEvent.change(textarea, { target: { value: 'a'.repeat(2005) } });

    const sendBtn = screen.getByRole('button', { name: 'Enviar avaliação e feedback' });
    const draftBtn = screen.getByRole('button', { name: 'Salvar rascunho' });

    expect(sendBtn).toBeDisabled();
    expect(draftBtn).toBeDisabled();

    expect(evaluationService.saveEvaluation).not.toHaveBeenCalled();
  });

  it('requires justification to submit changes for already submitted evaluation', async () => {
    vi.mocked(evaluationService.getEvaluation).mockResolvedValue({
      ...mockEvalData,
      status: 'ENVIADA',
    });
    vi.mocked(evaluationService.saveEvaluation).mockResolvedValue(mockEvalData);
    renderPage();

    await waitFor(() => {
      expect(
        screen.getByText('Esta avaliação já foi enviada. Não é permitido salvá-la como rascunho.'),
      ).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação e feedback' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: /confirmar/i }));
    expect(screen.getByText('Mínimo de 10 caracteres.')).toBeInTheDocument();

    await userEvent.type(
      screen.getByPlaceholderText(/alteração/i),
      'Justificativa de teste válida',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: /confirmar/i }));

    expect(evaluationService.saveEvaluation).toHaveBeenCalledWith('sess-1', 'st-1', {
      itens: [
        { criterioId: 'crit-1', nota: 8 },
        { criterioId: 'crit-2', nota: 6 },
      ],
      enviar: true,
      justificativa: 'Justificativa de teste válida',
      notaCargo: null,
    });
  });

  it('blocks actions and shows alert when planning poker is active', async () => {
    vi.mocked(planningPokerService.getAvailability).mockResolvedValue({
      disponivel: true,
      motivo: null,
      presentes: 2,
      pokerAbertoId: 'poker-1',
    });

    renderPage();

    expect(
      await screen.findByText(
        /a avaliação direta do tutor está bloqueada enquanto o planning poker estiver ativo/i,
      ),
    ).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Enviar avaliação e feedback' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled();
  });

  it('displays active and deactivated tags in QuickObservationsCard, increments active tag, and rolls back 403 undo', async () => {
    vi.mocked(observationService.listTags).mockResolvedValue([{ id: 't1', nome: 'Atraso' }]);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [
        {
          id: 'obs-1',
          marcacoes: [{ id: 't1', nome: 'Atraso' }],
          texto: null,
          criadaEm: '2026-11-29T10:00:00.000Z',
        },
        {
          id: 'obs-old',
          marcacoes: [{ id: 't-old', nome: 'Tag Desativada' }],
          texto: null,
          criadaEm: '2026-11-29T09:00:00.000Z',
        },
      ],
      contagem: { t1: 1, 't-old': 2 },
    });
    vi.mocked(observationService.registerObservation).mockResolvedValue({
      id: 'obs-2',
      marcacoes: [{ id: 't1', nome: 'Atraso' }],
      texto: null,
      criadaEm: '2026-11-29T11:00:00.000Z',
    });
    vi.mocked(observationService.undoObservation).mockRejectedValueOnce(
      new ApiError(403, ['Só quem registrou a observação pode desfazê-la.']),
    );

    renderPage();

    expect(await screen.findByText('Atraso')).toBeInTheDocument();
    expect(screen.getByText('Tag Desativada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aumentar marcação Tag Desativada' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Aumentar marcação Atraso' }));
    expect(observationService.registerObservation).toHaveBeenCalledWith('sess-1', 'st-1', {
      marcacaoIds: ['t1'],
    });
    const atrasoRow = screen.getByText('Atraso').closest('div')!;
    expect(within(atrasoRow).getByText('2')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Diminuir marcação Tag Desativada' }));
    expect(
      await screen.findByText('Só quem registrou a observação pode desfazê-la.'),
    ).toBeInTheDocument();
    const oldRow = screen.getByText('Tag Desativada').closest('div')!;
    expect(within(oldRow).getByText('2')).toBeInTheDocument();
  });

  it('shows error alert with retry when observations fail to load', async () => {
    vi.mocked(observationService.listStudentObservations)
      .mockRejectedValueOnce(new ApiError(500, ['Erro ao carregar observações.']))
      .mockResolvedValueOnce({
        observacoes: [
          {
            id: 'obs-1',
            marcacoes: [{ id: 't1', nome: 'Atraso' }],
            texto: null,
            criadaEm: '2026-11-29T10:00:00.000Z',
          },
        ],
        contagem: { t1: 1 },
      });

    renderPage();

    expect(await screen.findByText('Erro ao carregar observações.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Atraso')).toBeInTheDocument();
    expect(observationService.listStudentObservations).toHaveBeenCalledTimes(2);
  });
});
