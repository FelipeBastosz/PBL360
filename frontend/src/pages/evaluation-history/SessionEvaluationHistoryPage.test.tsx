import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ApiError } from '@/services/apiError';
import { evaluationService } from '@/services/evaluation.service';
import { evaluationHistoryService } from '@/services/evaluationHistory.service';
import { observationService } from '@/services/observation.service';
import type { UserResponse } from '@/types/auth';
import type { StudentEvaluationHistoryItem } from '@/types/evaluationHistory';
import SessionEvaluationHistoryPage from './SessionEvaluationHistoryPage';

vi.mock('@/services/evaluationHistory.service', () => ({
  evaluationHistoryService: { list: vi.fn(), detail: vi.fn() },
}));
vi.mock('@/services/evaluation.service', () => ({
  evaluationService: { adjustSelfAssessment: vi.fn() },
}));
vi.mock('@/services/observation.service', () => ({
  observationService: { listTags: vi.fn(), listStudentObservations: vi.fn() },
}));
const notify = vi.fn();
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ notify }) }));
vi.mock('@/services/user.service', () => ({
  userService: { getPhoto: vi.fn().mockResolvedValue(new Blob()) },
}));

const mockTeacher: UserResponse = {
  id: 'tutor-1',
  nome: 'Professor Silva',
  email: 'prof@test.com',
  tipo: 'PROFESSOR',
  matricula: null,
  possuiFoto: false,
  ativo: true,
  criadoEm: '2026-01-01',
};

const students: StudentEvaluationHistoryItem[] = [
  {
    alunoId: 'aluno-1',
    nome: 'Elisa Nunes',
    matricula: '26121194',
    notaAluno: 8,
    notaAlunoOriginal: null,
    notaTutor: 7,
    notaPares: 8,
    avaliacoesPares: 2,
    situacaoAjuste: 'SEM_AJUSTE',
  },
  {
    alunoId: 'aluno-2',
    nome: 'Carla Rocha',
    matricula: '26121192',
    notaAluno: 8.5,
    notaAlunoOriginal: 9.5,
    notaTutor: 8,
    notaPares: 9,
    avaliacoesPares: 2,
    situacaoAjuste: 'AJUSTADA',
  },
  {
    alunoId: 'aluno-3',
    nome: 'Bruno Mendes',
    matricula: '26121191',
    notaAluno: null,
    notaAlunoOriginal: null,
    notaTutor: null,
    notaPares: null,
    avaliacoesPares: 0,
    situacaoAjuste: 'SEM_AJUSTE',
  },
];

const emptyDetail = {
  aluno: { alunoId: 'aluno-1', nome: 'Elisa Nunes' },
  autoavaliacao: { status: 'ENVIADA', enviadaEm: null, notaConsolidada: 8, itens: [] },
  pares: [],
  planningPoker: null,
  ajustes: [],
};

const pokerStudents: StudentEvaluationHistoryItem[] = [
  {
    alunoId: 'aluno-5',
    nome: 'Fábio Prado',
    matricula: '26121200',
    notaAluno: null,
    notaAlunoOriginal: null,
    notaTutor: null,
    notaPares: 7.5,
    avaliacoesPares: 3,
    situacaoAjuste: 'SEM_AJUSTE',
    origem: 'PLANNING_POKER',
  },
  {
    alunoId: 'aluno-6',
    nome: 'Gabi Torres',
    matricula: '26121201',
    notaAluno: null,
    notaAlunoOriginal: 6,
    notaTutor: null,
    notaPares: 8,
    avaliacoesPares: 3,
    situacaoAjuste: 'AJUSTADA',
    origem: 'PLANNING_POKER',
  },
  {
    alunoId: 'aluno-7',
    nome: 'Hugo Lima',
    matricula: '26121202',
    notaAluno: null,
    notaAlunoOriginal: null,
    notaTutor: null,
    notaPares: null,
    avaliacoesPares: 0,
    situacaoAjuste: 'SEM_AJUSTE',
    origem: null,
  },
];

const pokerDetail = {
  ...emptyDetail,
  aluno: { alunoId: 'aluno-5', nome: 'Fábio Prado' },
  planningPoker: {
    rodadaId: 'rodada-1',
    numero: 1,
    anonimo: false,
    media: 7.5,
    notaDecidida: 7.5,
    notaVigente: 7.5,
    ajustadaNaMesa: false,
    justificativaMesa: null,
    decididaEm: '2026-10-15T12:00:00Z',
    decididaPor: { id: 'tutor-1', nome: 'Professor Silva' },
    votos: [
      { avaliadorId: 'aluno-6', avaliadorNome: 'Gabi Torres', nota: 7 },
      { avaliadorId: 'aluno-7', avaliadorNome: 'Hugo Lima', nota: 8 },
    ],
  },
};

const peerOnlyStudent: StudentEvaluationHistoryItem = {
  alunoId: 'aluno-4',
  nome: 'Diego Alves',
  matricula: '26121199',
  notaAluno: null,
  notaAlunoOriginal: null,
  notaTutor: null,
  notaPares: 8.5,
  avaliacoesPares: 3,
  situacaoAjuste: 'SEM_AJUSTE',
};

function renderPage() {
  return render(
    <AuthContext.Provider
      value={{ user: mockTeacher, isAuthenticated: true, login: vi.fn(), logout: vi.fn() }}
    >
      <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1/sessoes/sess-1/historico']}>
        <Routes>
          <Route
            path="/turmas/:roomId/problemas/:problemId/sessoes/:sessionId/historico"
            element={<SessionEvaluationHistoryPage />}
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function cardOf(name: string) {
  return screen.getByRole('heading', { name }).closest('article') as HTMLElement;
}

describe('SessionEvaluationHistoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(evaluationHistoryService.list).mockResolvedValue({ alunos: students });
    vi.mocked(evaluationHistoryService.detail).mockResolvedValue(emptyDetail);
    vi.mocked(observationService.listTags).mockResolvedValue([]);
    vi.mocked(observationService.listStudentObservations).mockResolvedValue({
      observacoes: [],
      contagem: {},
    });
  });

  describe('score cards', () => {
    it('shows every score rounded to one decimal place in pt-BR format', async () => {
      vi.mocked(evaluationHistoryService.list).mockResolvedValue({
        alunos: [{ ...students[0], notaAluno: 8.25, notaTutor: 7.333 }],
      });
      renderPage();

      await screen.findByRole('heading', { name: 'Elisa Nunes' });
      const elisa = cardOf('Elisa Nunes');
      expect(within(elisa).getByText('8,3')).toBeInTheDocument();
      expect(within(elisa).getByText('7,3')).toBeInTheDocument();
      expect(elisa).not.toHaveTextContent(/\d[.,]\d{2}/);
    });

    it('compares the student score with the tutor score when there is no adjustment', async () => {
      renderPage();

      await screen.findByRole('heading', { name: 'Elisa Nunes' });
      const elisa = cardOf('Elisa Nunes');
      expect(within(elisa).getByText('Sem ajuste do tutor')).toBeInTheDocument();
      expect(within(elisa).getByText('8,0')).toBeInTheDocument();
      expect(within(elisa).getByText('7,0')).toBeInTheDocument();
      expect(evaluationHistoryService.list).toHaveBeenCalledWith('sess-1');
    });

    it('compares the original student score with the adjusted score', async () => {
      renderPage();

      await screen.findByRole('heading', { name: 'Carla Rocha' });
      const carla = cardOf('Carla Rocha');
      expect(within(carla).getByText('Ajustada com justificativa')).toBeInTheDocument();
      expect(within(carla).getByText('9,5')).toBeInTheDocument();
      expect(within(carla).getByText('8,5')).toBeInTheDocument();
    });

    it('marks the student evaluation as pending when there is no score', async () => {
      renderPage();

      await screen.findByRole('heading', { name: 'Bruno Mendes' });
      expect(within(cardOf('Bruno Mendes')).getByText('Avaliação pendente')).toBeInTheDocument();
      expect(within(cardOf('Bruno Mendes')).getByText('Aluno')).toBeInTheDocument();
    });

    it('displays "Pares" when peer evaluation is submitted without self-assessment', async () => {
      vi.mocked(evaluationHistoryService.list).mockResolvedValue({
        alunos: [
          {
            alunoId: 'aluno-4',
            nome: 'Diego Alves',
            matricula: '26121199',
            notaAluno: null,
            notaAlunoOriginal: null,
            notaTutor: null,
            notaPares: 8.5,
            avaliacoesPares: 3,
            situacaoAjuste: 'SEM_AJUSTE',
          },
        ],
      });
      renderPage();

      await screen.findByRole('heading', { name: 'Diego Alves' });
      const diego = cardOf('Diego Alves');
      expect(within(diego).getByText('Pares')).toBeInTheDocument();
      expect(within(diego).getByText('8,5')).toBeInTheDocument();
    });
  });

  describe('grade adjustment', () => {
    it('opens the adjustment sheet only when the student has a submitted or peer score', async () => {
      renderPage();
      await screen.findByRole('heading', { name: 'Elisa Nunes' });

      expect(
        within(cardOf('Bruno Mendes')).queryByRole('button', {
          name: 'Ajustar nota de Bruno Mendes',
        }),
      ).not.toBeInTheDocument();

      await userEvent.click(cardOf('Bruno Mendes'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Ajustar nota de Elisa Nunes' }));

      expect(screen.getByRole('dialog', { name: 'Elisa Nunes' })).toBeInTheDocument();
    });

    it('does not allow opening the adjustment modal while peer grade is not yet available', async () => {
      vi.mocked(evaluationHistoryService.list).mockResolvedValue({
        alunos: [
          {
            alunoId: 'aluno-4',
            nome: 'Diego Alves',
            matricula: '26121199',
            notaAluno: null,
            notaAlunoOriginal: null,
            notaTutor: null,
            notaPares: null,
            avaliacoesPares: 2,
            situacaoAjuste: 'SEM_AJUSTE',
          },
        ],
      });
      renderPage();
      await screen.findByRole('heading', { name: 'Diego Alves' });

      expect(
        within(cardOf('Diego Alves')).queryByRole('button', {
          name: 'Ajustar nota de Diego Alves',
        }),
      ).not.toBeInTheDocument();

      await userEvent.click(cardOf('Diego Alves'));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('updates the card with the saved tutor adjustment', async () => {
      vi.mocked(evaluationService.adjustSelfAssessment).mockResolvedValue({
        alunoId: 'aluno-1',
        notaOriginal: 8,
        notaVigente: 6.5,
        ajuste: {
          valorAnterior: 8,
          valorNovo: 6.5,
          justificativa: 'Revisado após conversa com o aluno.',
          autor: { id: 'tutor-1', nome: 'Professor Silva' },
          ajustadoEm: '2026-10-15T12:00:00Z',
        },
      });
      renderPage();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Elisa Nunes' }),
      );

      const grade = screen.getByLabelText('Nova nota');
      await userEvent.clear(grade);
      await userEvent.type(grade, '6.5');
      await userEvent.type(
        screen.getByLabelText('Justificativa do ajuste'),
        'Revisado após conversa com o aluno.',
      );
      await userEvent.click(screen.getByRole('button', { name: 'Salvar ajuste' }));

      expect(evaluationService.adjustSelfAssessment).toHaveBeenCalledWith('sess-1', 'aluno-1', {
        novaNota: 6.5,
        justificativa: 'Revisado após conversa com o aluno.',
        tipo: 'AUTOAVALIACAO',
      });
      expect(await within(cardOf('Elisa Nunes')).findByText('6,5')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('hides the peer warning banner when adjusting a peer score', async () => {
      vi.mocked(evaluationHistoryService.list).mockResolvedValue({ alunos: [peerOnlyStudent] });
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Diego Alves' }),
      );

      expect(screen.getByRole('dialog', { name: 'Diego Alves' })).toBeInTheDocument();
      expect(screen.queryByText(/sobrescreverá a média dos pares/i)).not.toBeInTheDocument();
    });

    it('saves the adjustment of a peer score as a peer adjustment', async () => {
      vi.mocked(evaluationHistoryService.list).mockResolvedValue({ alunos: [peerOnlyStudent] });
      vi.mocked(evaluationService.adjustSelfAssessment).mockResolvedValue({
        alunoId: 'aluno-4',
        notaOriginal: 8.5,
        notaVigente: 9.0,
        ajuste: {
          valorAnterior: 8.5,
          valorNovo: 9.0,
          justificativa: 'Nota revisada pelo tutor.',
          autor: { id: 'tutor-1', nome: 'Professor Silva' },
          ajustadoEm: '2026-10-15T12:00:00Z',
        },
      });
      renderPage();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Diego Alves' }),
      );

      const grade = screen.getByLabelText('Nova nota');
      await userEvent.clear(grade);
      await userEvent.type(grade, '9.0');
      await userEvent.type(
        screen.getByLabelText('Justificativa do ajuste'),
        'Nota revisada pelo tutor.',
      );
      await userEvent.click(screen.getByRole('button', { name: 'Salvar ajuste' }));

      expect(evaluationService.adjustSelfAssessment).toHaveBeenCalledWith('sess-1', 'aluno-4', {
        novaNota: 9.0,
        justificativa: 'Nota revisada pelo tutor.',
        tipo: 'PARES',
      });
      await userEvent.click(screen.getByRole('button', { name: 'Ajustar nota de Diego Alves' }));
      expect(screen.queryByText(/sobrescreverá a média dos pares/i)).not.toBeInTheDocument();
    });
  });

  it('shows an error when the history cannot be loaded', async () => {
    vi.mocked(evaluationHistoryService.list).mockRejectedValue(
      new ApiError(403, ['Você não tem acesso a esta sessão.']),
    );
    renderPage();

    expect(await screen.findByText('Você não tem acesso a esta sessão.')).toBeInTheDocument();
  });

  it('shows the empty state when no student attended the session', async () => {
    vi.mocked(evaluationHistoryService.list).mockResolvedValue({ alunos: [] });
    renderPage();

    expect(
      await screen.findByText('Nenhum aluno com presença registrada nesta sessão.'),
    ).toBeInTheDocument();
  });

  describe('planning poker', () => {
    beforeEach(() => {
      vi.mocked(evaluationHistoryService.list).mockResolvedValue({ alunos: pokerStudents });
      vi.mocked(evaluationHistoryService.detail).mockResolvedValue(pokerDetail);
    });

    it('shows the decided poker grade instead of a pending evaluation', async () => {
      renderPage();

      await screen.findByRole('heading', { name: 'Fábio Prado' });
      const fabio = cardOf('Fábio Prado');
      expect(within(fabio).getByText('Sem ajuste do tutor')).toBeInTheDocument();
      expect(within(fabio).getByText('Poker')).toBeInTheDocument();
      expect(within(fabio).getByText('7,5')).toBeInTheDocument();
      expect(within(fabio).queryByText('Avaliação pendente')).not.toBeInTheDocument();
    });

    it('compares the original poker grade with the adjusted grade', async () => {
      renderPage();

      await screen.findByRole('heading', { name: 'Gabi Torres' });
      const gabi = cardOf('Gabi Torres');
      expect(within(gabi).getByText('Ajustada com justificativa')).toBeInTheDocument();
      expect(within(gabi).getByText('6,0')).toBeInTheDocument();
      expect(within(gabi).getByText('8,0')).toBeInTheDocument();
    });

    it('keeps a student without poker grade pending with no adjustment button', async () => {
      renderPage();

      await screen.findByRole('heading', { name: 'Hugo Lima' });
      const hugo = cardOf('Hugo Lima');
      expect(within(hugo).getByText('Avaliação pendente')).toBeInTheDocument();
      expect(
        within(hugo).queryByRole('button', { name: 'Ajustar nota de Hugo Lima' }),
      ).not.toBeInTheDocument();
    });

    it('opens the modal showing the current poker grade with the round details', async () => {
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Fábio Prado' }),
      );

      const dialog = screen.getByRole('dialog', { name: 'Fábio Prado' });
      expect(within(dialog).getByLabelText('Nota do planning poker')).toHaveValue('7,5');
      expect(await within(dialog).findByText('Média dos votos')).toBeInTheDocument();
      expect(within(dialog).getByText('7,0 · 8,0')).toBeInTheDocument();
      expect(evaluationHistoryService.detail).toHaveBeenCalledWith('sess-1', 'aluno-5');
    });

    it('updates the card after sending the poker adjustment as a peer adjustment', async () => {
      vi.mocked(evaluationService.adjustSelfAssessment).mockResolvedValue({
        alunoId: 'aluno-5',
        notaOriginal: 7.5,
        notaVigente: 9,
        ajuste: {
          valorAnterior: 7.5,
          valorNovo: 9,
          justificativa: 'Destaque na condução do grupo.',
          autor: { id: 'tutor-1', nome: 'Professor Silva' },
          ajustadoEm: '2026-10-15T12:00:00Z',
        },
      });
      renderPage();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Fábio Prado' }),
      );

      const grade = screen.getByLabelText('Nova nota');
      await userEvent.clear(grade);
      await userEvent.type(grade, '9');
      await userEvent.type(
        screen.getByLabelText('Justificativa do ajuste'),
        'Destaque na condução do grupo.',
      );
      await userEvent.click(screen.getByRole('button', { name: 'Salvar ajuste' }));

      expect(evaluationService.adjustSelfAssessment).toHaveBeenCalledWith('sess-1', 'aluno-5', {
        novaNota: 9,
        justificativa: 'Destaque na condução do grupo.',
        tipo: 'PARES',
      });
      const fabio = cardOf('Fábio Prado');
      expect(await within(fabio).findByText('Ajustada com justificativa')).toBeInTheDocument();
      expect(within(fabio).getByText('7,5')).toBeInTheDocument();
      expect(within(fabio).getByText('9,0')).toBeInTheDocument();
    });

    it('loads the detail again when the modal is reopened after a failure', async () => {
      vi.mocked(evaluationHistoryService.detail)
        .mockRejectedValueOnce(new ApiError(500, ['Falha']))
        .mockResolvedValue(pokerDetail);
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Fábio Prado' }),
      );
      expect(
        await screen.findByText('Não foi possível carregar o histórico do aluno.'),
      ).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));

      await userEvent.click(screen.getByRole('button', { name: 'Ajustar nota de Fábio Prado' }));

      expect(await screen.findByText('Média dos votos')).toBeInTheDocument();
      expect(
        screen.queryByText('Não foi possível carregar o histórico do aluno.'),
      ).not.toBeInTheDocument();
      expect(evaluationHistoryService.detail).toHaveBeenCalledTimes(2);
    });
  });

  describe('student observations accordion', () => {
    const observationsResponse = {
      observacoes: [
        {
          id: 'obs-1',
          marcacoes: [{ id: 't1', nome: 'Celular fora de contexto' }],
          texto: null,
          criadaEm: '2026-10-15T10:00:00Z',
        },
        {
          id: 'obs-2',
          marcacoes: [{ id: 't2', nome: 'Contribuição relevante' }],
          texto: null,
          criadaEm: '2026-10-15T10:05:00Z',
        },
      ],
      contagem: { t1: 2, t2: 1 },
    };

    it('does not load observations before the modal opens', async () => {
      renderPage();
      await screen.findByRole('heading', { name: 'Elisa Nunes' });

      expect(vi.mocked(observationService.listStudentObservations).mock.calls).toEqual([]);
      expect(vi.mocked(observationService.listTags).mock.calls).toEqual([]);
    });

    it('loads the student observations once when the modal opens', async () => {
      vi.mocked(observationService.listStudentObservations).mockResolvedValue(observationsResponse);
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Elisa Nunes' }),
      );

      expect(screen.getByRole('dialog', { name: 'Elisa Nunes' })).toBeInTheDocument();
      expect(vi.mocked(observationService.listStudentObservations).mock.calls).toEqual([
        ['sess-1', 'aluno-1'],
      ]);
      expect(vi.mocked(observationService.listTags).mock.calls).toEqual([]);
    });

    it('shows the total tag count in the accordion header', async () => {
      vi.mocked(observationService.listStudentObservations).mockResolvedValue(observationsResponse);
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Elisa Nunes' }),
      );

      const dialog = screen.getByRole('dialog', { name: 'Elisa Nunes' });
      const accordionBtn = await within(dialog).findByRole('button', {
        name: /Observações da sessão/i,
      });
      expect(within(accordionBtn).getByLabelText('3 marcações')).toHaveTextContent('3');
    });

    it('lists the observations read-only when the accordion expands', async () => {
      vi.mocked(observationService.listStudentObservations).mockResolvedValue(observationsResponse);
      renderPage();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Elisa Nunes' }),
      );
      const dialog = screen.getByRole('dialog', { name: 'Elisa Nunes' });
      await userEvent.click(
        await within(dialog).findByRole('button', { name: /Observações da sessão/i }),
      );

      expect(within(dialog).getByText('Celular fora de contexto')).toBeInTheDocument();
      expect(within(dialog).getByText('Contribuição relevante')).toBeInTheDocument();
      expect(
        within(dialog).queryByRole('button', {
          name: /Aumentar|Diminuir|Marcar|Outras marcações/i,
        }),
      ).not.toBeInTheDocument();
    });

    it('shows error alert with retry inside modal when observations fail to load', async () => {
      vi.mocked(observationService.listStudentObservations)
        .mockRejectedValueOnce(new ApiError(500, ['Falha ao buscar marcações.']))
        .mockResolvedValueOnce({ observacoes: [], contagem: {} });

      renderPage();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Ajustar nota de Elisa Nunes' }),
      );

      const dialog = screen.getByRole('dialog', { name: 'Elisa Nunes' });
      expect(await within(dialog).findByText('Falha ao buscar marcações.')).toBeInTheDocument();

      await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
      const accordionBtn = await within(dialog).findByRole('button', {
        name: /Observações da sessão/i,
      });
      expect(within(accordionBtn).getByLabelText('0 marcações')).toHaveTextContent('0');
    });
  });
});
