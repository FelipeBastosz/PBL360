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
    return render(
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

  function findFeedbackTextarea() {
    return screen.findByPlaceholderText('Escreva aqui um feedback para o(a) aluno(a)...');
  }

  describe('criteria grades', () => {
    it('renders the student criteria with their weights', async () => {
      renderPage();

      expect(await screen.findByText('Notas do aluno: Ana Souza')).toBeInTheDocument();
      expect(screen.getByText('Seguimento')).toBeInTheDocument();
      expect(screen.getByText('Peso 3,0')).toBeInTheDocument();
    });

    it('fills the criteria inputs with the saved grades', async () => {
      renderPage();

      expect(await screen.findByLabelText('Nota de Seguimento')).toHaveValue('8,0');
      expect(screen.getByLabelText('Nota de Participação')).toHaveValue('6,0');
    });

    it('computes the final session grade from the weighted criteria', async () => {
      renderPage();

      expect(await screen.findByText('Nota final da sessão')).toBeInTheDocument();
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

    it('increments the criterion grade by one point', async () => {
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Aumentar nota de Seguimento' }),
      );

      expect(screen.getByLabelText('Nota de Seguimento')).toHaveValue('9,0');
    });

    it('saves the incremented grades as a draft', async () => {
      vi.mocked(evaluationService.saveEvaluation).mockResolvedValue(mockEvalData);
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Aumentar nota de Seguimento' }),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

      expect(vi.mocked(evaluationService.saveEvaluation).mock.calls).toEqual([
        [
          'sess-1',
          'st-1',
          {
            itens: [
              { criterioId: 'crit-1', nota: 9 },
              { criterioId: 'crit-2', nota: 6 },
            ],
            enviar: false,
            justificativa: undefined,
            notaCargo: null,
          },
        ],
      ]);
      expect(vi.mocked(evaluationService.saveFeedback).mock.calls).toEqual([
        ['sess-1', 'st-1', ''],
      ]);
    });
  });

  describe('feedback saving', () => {
    beforeEach(() => {
      vi.mocked(evaluationService.saveEvaluation).mockResolvedValue(mockEvalData);
      vi.mocked(evaluationService.saveFeedback).mockResolvedValue(null);
    });

    it('sends an explicit empty feedback for whitespace-only text', async () => {
      renderPage();

      await userEvent.type(await findFeedbackTextarea(), '   ');
      await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação e feedback' }));

      await waitFor(() => {
        expect(vi.mocked(evaluationService.saveEvaluation).mock.calls).toHaveLength(1);
        expect(vi.mocked(evaluationService.saveFeedback).mock.calls).toEqual([
          ['sess-1', 'st-1', ''],
        ]);
      });
    });

    it('saves the trimmed feedback text', async () => {
      renderPage();

      await userEvent.type(await findFeedbackTextarea(), '  Boa participação.  ');
      await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação e feedback' }));

      await waitFor(() => {
        expect(vi.mocked(evaluationService.saveFeedback).mock.calls).toEqual([
          ['sess-1', 'st-1', 'Boa participação.'],
        ]);
      });
    });

    describe('with a previously saved feedback', () => {
      beforeEach(() => {
        vi.mocked(evaluationService.getFeedback).mockResolvedValueOnce({
          id: 'fb-1',
          texto: 'Feedback anterior que será apagado.',
          criadoEm: '2026-10-10T10:00:00Z',
        });
      });

      it('clears the previous feedback on draft save while preserving grades', async () => {
        renderPage();

        const textarea = await findFeedbackTextarea();
        expect(textarea).toHaveValue('Feedback anterior que será apagado.');

        await userEvent.clear(textarea);
        await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

        await waitFor(() => {
          expect(vi.mocked(evaluationService.saveEvaluation).mock.calls).toEqual([
            [
              'sess-1',
              'st-1',
              {
                itens: [
                  { criterioId: 'crit-1', nota: 8 },
                  { criterioId: 'crit-2', nota: 6 },
                ],
                enviar: false,
                justificativa: undefined,
                notaCargo: null,
              },
            ],
          ]);
          expect(vi.mocked(evaluationService.saveFeedback).mock.calls).toEqual([
            ['sess-1', 'st-1', ''],
          ]);
        });
      });

      it('reopens with an empty feedback over the saved grades', async () => {
        const { unmount } = renderPage();

        await userEvent.clear(await findFeedbackTextarea());
        await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
        await waitFor(() => {
          expect(vi.mocked(evaluationService.saveFeedback).mock.calls).toHaveLength(1);
        });

        unmount();
        vi.mocked(evaluationService.getFeedback).mockResolvedValueOnce(null);
        renderPage();

        expect(await findFeedbackTextarea()).toHaveValue('');
        expect(screen.getByLabelText('Nota de Seguimento')).toHaveValue('8,0');
        expect(screen.getByLabelText('Nota de Participação')).toHaveValue('6,0');
      });
    });

    it('disables both save actions when feedback exceeds 2000 characters', async () => {
      renderPage();

      fireEvent.change(await findFeedbackTextarea(), { target: { value: 'a'.repeat(2005) } });

      expect(screen.getByRole('button', { name: 'Enviar avaliação e feedback' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled();
      expect(evaluationService.saveEvaluation).not.toHaveBeenCalled();
    });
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

  it('disables the save actions behind an alert while planning poker is active', async () => {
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

  describe('QuickObservationsCard', () => {
    beforeEach(() => {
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
    });

    it('lists deactivated tags with a disabled increment button', async () => {
      renderPage();

      expect(await screen.findByText('Atraso')).toBeInTheDocument();
      expect(screen.getByText('Tag Desativada')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Aumentar marcação Tag Desativada' }),
      ).toBeDisabled();
    });

    it('registers an observation when incrementing an active tag', async () => {
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Aumentar marcação Atraso' }),
      );

      expect(vi.mocked(observationService.registerObservation).mock.calls).toEqual([
        ['sess-1', 'st-1', { marcacaoIds: ['t1'] }],
      ]);
      expect(within(screen.getByText('Atraso').closest('div')!).getByText('2')).toBeInTheDocument();
    });

    it('restores the deactivated tag count after a 403 undo error', async () => {
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Diminuir marcação Tag Desativada' }),
      );

      expect(
        await screen.findByText('Só quem registrou a observação pode desfazê-la.'),
      ).toBeInTheDocument();
      expect(
        within(screen.getByText('Tag Desativada').closest('div')!).getByText('2'),
      ).toBeInTheDocument();
    });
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
