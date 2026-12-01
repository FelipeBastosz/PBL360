import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { observationService } from '@/services/observation.service';
import type { PlanningPokerState } from '@/types/planningPoker';
import { aRound, aState, anActions, STUDENTS } from './pokerTestFixtures';
import { TutorPokerScreen } from './TutorPokerScreen';
import type { PokerActions } from './usePokerActions';

vi.mock('@/services/user.service', () => ({
  userService: { getPhoto: vi.fn().mockRejectedValue(new Error('sem foto')) },
}));

vi.mock('@/services/observation.service', () => ({
  observationService: { listTags: vi.fn(), listStudentObservations: vi.fn() },
}));

function renderTutor(state: PlanningPokerState, actions: PokerActions = anActions()) {
  return render(
    <TutorPokerScreen
      sessionId="sess-1"
      state={state}
      connection="live"
      sessionLabel="Sessão 3 · 12 out"
      actions={actions}
      onClosed={vi.fn()}
    />,
  );
}

const revealed = (anonimo = false) =>
  aState({
    anonimo,
    rodadaAtual: aRound({
      status: 'REVELADA',
      votaram: 2,
      revelacao: {
        votos: [
          {
            lugar: 2,
            nota: 8,
            alunoId: anonimo ? null : 'aluno-2',
            nome: anonimo ? null : 'Bruno Lima',
          },
          {
            lugar: 3,
            nota: 9,
            alunoId: anonimo ? null : 'aluno-3',
            nome: anonimo ? null : 'Carla Mendes',
          },
        ],
        media: 8.5,
        totalVotos: 2,
        faltaram: 1,
      },
    }),
  });

describe('TutorPokerScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(observationService.listTags).mockResolvedValue([]);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [],
      contagem: {},
    });
  });

  it('shows the next student and opens the round in sequential mode', async () => {
    const actions = anActions();
    renderTutor(aState(), actions);

    expect(screen.getByText('Pronto para a rodada 1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Próximo aluno' }));

    expect(actions.openRound).toHaveBeenCalledWith();
  });

  it('lets the tutor reorder the queue', async () => {
    const actions = anActions();
    renderTutor(aState(), actions);

    await userEvent.click(screen.getByRole('button', { name: 'Editar fila' }));
    await userEvent.click(screen.getByRole('button', { name: 'Subir Carla Mendes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar fila' }));

    expect(actions.reorder).toHaveBeenCalledWith(['aluno-1', 'aluno-3', 'aluno-2', 'aluno-4']);
  });

  it('counts the votes as they arrive without showing scores', async () => {
    renderTutor(aState({ rodadaAtual: aRound() }));

    expect(await screen.findByLabelText('0 marcações')).toBeInTheDocument();
    expect(screen.getByText(/de 3 votaram/)).toHaveTextContent('1 de 3 votaram');
    expect(screen.getByRole('img', { name: 'Bruno Lima, já votou' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Carla Mendes, aguardando voto' })).toBeInTheDocument();
  });

  it('asks for confirmation before revealing with missing votes', async () => {
    const actions = anActions();
    renderTutor(aState({ rodadaAtual: aRound() }), actions);

    await userEvent.click(screen.getByRole('button', { name: 'Revelar votos' }));
    const dialog = screen.getByRole('dialog', { name: 'Revelar votos agora?' });
    expect(within(dialog).getByText('2 alunos ainda não votaram')).toBeInTheDocument();
    expect(within(dialog).getByText(/Faltam Carla e Diego/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revelar mesmo assim' }));

    expect(actions.reveal).toHaveBeenCalledWith('rodada-1');
  });

  it('shows the average and the cards after the reveal', async () => {
    renderTutor(revealed());

    expect(await screen.findByLabelText('0 marcações')).toBeInTheDocument();
    expect(screen.getByText('8,5')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Lugar 2: 8,0' })).toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeInTheDocument();
  });

  it('requires a justification to adjust the grade', async () => {
    const actions = anActions();
    renderTutor(revealed(), actions);

    await userEvent.click(screen.getByRole('button', { name: 'Reajustar nota' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nota ajustada' }));
    expect(screen.getByText('Mínimo de 10 caracteres.')).toBeInTheDocument();
    expect(actions.adjust).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Aumentar nota' }));
    await userEvent.type(
      screen.getByPlaceholderText('Motivo do ajuste da nota...'),
      'Conduziu a síntese.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nota ajustada' }));

    expect(actions.adjust).toHaveBeenCalledWith('rodada-1', 8.6, 'Conduziu a síntese.');
  });

  it('starts the adjustment from the average rounded to one decimal place', async () => {
    const state = revealed();
    const round = state.rodadaAtual!;
    const actions = anActions();
    renderTutor(
      { ...state, rodadaAtual: { ...round, revelacao: { ...round.revelacao!, media: 8.75 } } },
      actions,
    );

    expect(screen.getByText('8,8')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reajustar nota' }));
    expect(screen.getByRole('textbox', { name: 'Nova nota' })).toHaveValue('8,8');
    await userEvent.click(screen.getByRole('button', { name: 'Aumentar nota' }));
    await userEvent.type(
      screen.getByPlaceholderText('Motivo do ajuste da nota...'),
      'Conduziu a síntese.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nota ajustada' }));

    expect(actions.adjust).toHaveBeenCalledWith('rodada-1', 8.9, 'Conduziu a síntese.');
  });

  it('hides who voted in anonymous mode', async () => {
    renderTutor(revealed(true));

    expect(await screen.findByLabelText('0 marcações')).toBeInTheDocument();
    expect(screen.getByText('Posições embaralhadas nesta rodada')).toBeInTheDocument();
    expect(screen.queryByText('Bruno')).not.toBeInTheDocument();
    expect(screen.queryByText('Carla')).not.toBeInTheDocument();
  });

  it('warns how many students stay without a grade when ending', async () => {
    renderTutor(aState({ fila: STUDENTS.slice(1).map((student) => student.alunoId) }));

    await userEvent.click(screen.getByRole('button', { name: 'Encerrar planning poker' }));

    expect(screen.getByText('3 alunos ficarão sem nota nesta avaliação.')).toBeInTheDocument();
  });

  it('does not fetch observations between rounds when no student is in focus', () => {
    renderTutor(aState());

    expect(observationService.listStudentObservations).not.toHaveBeenCalled();
    expect(observationService.listTags).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: /Observações da sessão/i }),
    ).not.toBeInTheDocument();
  });

  it('loads read-only observations on demand during voting and reveal without calling listTags', async () => {
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [
        {
          id: 'obs-1',
          marcacoes: [{ id: 't1', nome: 'Atraso' }],
          texto: null,
          criadaEm: '2026-11-29T10:00:00.000Z',
        },
        {
          id: 'obs-2',
          marcacoes: [{ id: 't2', nome: 'Contribuição relevante' }],
          texto: null,
          criadaEm: '2026-11-29T10:05:00.000Z',
        },
      ],
      contagem: { t1: 2, t2: 1 },
    });

    const { rerender } = renderTutor(aState({ rodadaAtual: aRound() }));

    expect(observationService.listStudentObservations).toHaveBeenCalledTimes(1);
    expect(observationService.listStudentObservations).toHaveBeenCalledWith('sess-1', 'aluno-1');
    expect(observationService.listTags).not.toHaveBeenCalled();

    const votingAccordion = await screen.findByRole('button', { name: /Observações da sessão/i });
    expect(within(votingAccordion).getByLabelText('3 marcações')).toHaveTextContent('3');
    await userEvent.click(votingAccordion);
    expect(screen.getByText('Atraso')).toBeInTheDocument();
    expect(screen.getByText('Contribuição relevante')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Aumentar|Diminuir|Marcar|Outras marcações/i }),
    ).not.toBeInTheDocument();

    rerender(
      <TutorPokerScreen
        sessionId="sess-1"
        state={revealed()}
        connection="live"
        sessionLabel="Sessão 3 · 12 out"
        actions={anActions()}
        onClosed={vi.fn()}
      />,
    );
    expect(observationService.listStudentObservations).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole('button', { name: /Observações da sessão/i }),
    ).toBeInTheDocument();
  });

  it('shows the same read-only observations accordion inside AdjustGradeModal without extra API calls and supports error retry', async () => {
    vi.mocked(observationService.listStudentObservations)
      .mockRejectedValueOnce(new ApiError(500, ['Erro ao carregar observações.']))
      .mockResolvedValueOnce({
        observacoes: [
          {
            id: 'obs-1',
            marcacoes: [{ id: 't1', nome: 'Celular fora de contexto' }],
            texto: null,
            criadaEm: '2026-11-29T10:00:00.000Z',
          },
        ],
        contagem: { t1: 2 },
      });

    renderTutor(revealed());

    expect(await screen.findByText('Erro ao carregar observações.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reajustar nota' }));

    const dialog = screen.getByRole('dialog', { name: 'Reajustar nota' });
    expect(await within(dialog).findByText('Erro ao carregar observações.')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));

    const modalAccordion = await within(dialog).findByRole('button', {
      name: /Observações da sessão/i,
    });
    expect(within(modalAccordion).getByLabelText('2 marcações')).toHaveTextContent('2');

    await userEvent.click(modalAccordion);
    const obsSection = within(dialog).getByRole('region', { name: 'Observações da sessão' });
    expect(within(obsSection).getByText('Celular fora de contexto')).toBeInTheDocument();
    expect(
      within(obsSection).queryByRole('button', {
        name: /Aumentar|Diminuir|Marcar|Outras marcações/i,
      }),
    ).not.toBeInTheDocument();
    expect(observationService.listStudentObservations).toHaveBeenCalledTimes(2);
    expect(observationService.listTags).not.toHaveBeenCalled();
  });
});
