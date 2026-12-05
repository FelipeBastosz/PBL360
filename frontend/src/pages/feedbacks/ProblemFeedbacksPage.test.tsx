import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedbackService } from '@/services/feedback.service';
import ProblemFeedbacksPage from './ProblemFeedbacksPage';

import { stub } from '@/testing/stub';
vi.mock('@/services/feedback.service', () => ({
  feedbackService: {
    getMyProblemFeedbacks: vi.fn(),
  },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'student-1', nome: 'Aluno Teste', tipo: 'ALUNO' },
  }),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/turmas/room-1/problemas/prob-1/feedbacks']}>
      <Routes>
        <Route path="/turmas/:roomId/problemas/:problemId" element={<p>Tela do Problema</p>} />
        <Route
          path="/turmas/:roomId/problemas/:problemId/feedbacks"
          element={<ProblemFeedbacksPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProblemFeedbacksPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders general feedback and sessions in order without general individual feedback', async () => {
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: 8.7,
      geral: {
        id: 'fb-geral',
        autor: { id: 'prof-1', nome: 'Prof. Silva' },
        texto: 'A turma desenvolveu ótimas hipóteses.',
        criadoEm: '2026-04-09T10:00:00Z',
        editadoEm: null,
        novo: true,
        nota: null,
      },
      sessoes: [
        {
          sessaoId: 'sess-1',
          rotulo: 'Sessão 1',
          data: '01-04-2026',
          feedback: {
            id: 'fb-s1',
            autor: { id: 'prof-1', nome: 'Prof. Silva' },
            texto: 'Bom início de abertura.',
            criadoEm: '2026-04-02T10:00:00Z',
            editadoEm: null,
            novo: false,
            nota: 8.5,
          },
        },
        {
          sessaoId: 'sess-2',
          rotulo: 'Sessão 2',
          data: '08-04-2026',
          feedback: null,
        },
      ],
    });

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Geral da Turma' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Feedback Individual' })).not.toBeInTheDocument();
    expect(screen.getByTestId('feedback-nota-final')).toHaveTextContent('Nota final 8,7');
    expect(screen.getByTestId('badge-novo')).toBeInTheDocument();
    expect(screen.getByText('A turma desenvolveu ótimas hipóteses.')).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Por Sessão' })).toBeInTheDocument();
    expect(screen.getByText('Bom início de abertura.')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-nota')).toHaveTextContent('Nota 8,5');
    expect(screen.getByText('Feedback ainda não disponível para esta sessão.')).toBeInTheDocument();
  });

  it('ignores legacy individual feedback fields without error', async () => {
    const legacyResponse = {
      notaFinal: null,
      individual: {
        id: 'fb-ind',
        autor: { id: 'prof-1', nome: 'Prof. Silva' },
        texto: 'Feedback individual legado.',
        criadoEm: '2026-04-10T10:00:00Z',
        editadoEm: null,
        novo: false,
        nota: 9.0,
      },
      geral: null,
      sessoes: [],
    };
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce(stub(legacyResponse));

    renderPage();

    expect(
      await screen.findByText('Nenhum feedback disponível para este problema ainda.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Feedback individual legado.')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Feedback Individual' })).not.toBeInTheDocument();
  });

  it('renders empty state when there are no feedbacks', async () => {
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: null,
      geral: null,
      sessoes: [],
    });

    renderPage();

    expect(
      await screen.findByText('Nenhum feedback disponível para este problema ainda.'),
    ).toBeInTheDocument();
  });

  it('renders the final score even when no feedbacks are available', async () => {
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: 8.75,
      geral: null,
      sessoes: [],
    });

    renderPage();

    expect(await screen.findByTestId('feedback-nota-final')).toHaveTextContent('Nota final 8,8');
    expect(
      screen.queryByText('Nenhum feedback disponível para este problema ainda.'),
    ).not.toBeInTheDocument();
  });

  it('hides general feedback section when unreleased and never exposes edit controls to students', async () => {
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: null,
      geral: null,
      sessoes: [
        {
          sessaoId: 'sess-1',
          rotulo: 'Sessão 1',
          data: '01-04-2026',
          feedback: {
            id: 'fb-sess-only',
            autor: { id: 'prof-1', nome: 'Prof. Silva' },
            texto: 'Bom desempenho na sessão.',
            criadoEm: '2026-04-10T10:00:00Z',
            editadoEm: null,
            novo: false,
            nota: null,
          },
        },
      ],
    });

    renderPage();

    expect(await screen.findByText('Bom desempenho na sessão.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Geral da Turma' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /salvar|editar/i })).not.toBeInTheDocument();
  });

  it('displays general feedback strictly in read-only mode when released to the student', async () => {
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: null,
      geral: {
        id: 'fb-geral-released',
        autor: { id: 'prof-1', nome: 'Prof. Silva' },
        texto: 'A turma demonstrou excelente organização.',
        criadoEm: '2026-04-11T10:00:00Z',
        editadoEm: null,
        novo: true,
        nota: null,
      },
      sessoes: [],
    });

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Geral da Turma' })).toBeInTheDocument();
    expect(screen.getByText('A turma demonstrou excelente organização.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /salvar|editar/i })).not.toBeInTheDocument();
  });

  it('displays session score and discreet notice when session has grade without textual feedback', async () => {
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: 8.5,
      geral: null,
      sessoes: [
        {
          sessaoId: 'sess-1',
          rotulo: 'Sessão 1',
          data: '01-04-2026',
          feedback: {
            id: null,
            autor: { id: 'prof-1', nome: 'Prof. Silva' },
            texto: null,
            criadoEm: '2026-04-02T10:00:00Z',
            editadoEm: null,
            novo: false,
            nota: 8.5,
          },
        },
        {
          sessaoId: 'sess-2',
          rotulo: 'Sessão 2',
          data: '08-04-2026',
          feedback: null,
        },
      ],
    });

    renderPage();

    expect(await screen.findByTestId('feedback-nota-final')).toHaveTextContent('Nota final 8,5');
    expect(screen.getByTestId('feedback-nota')).toHaveTextContent('Nota 8,5');
    expect(screen.getByText('Sessão 1 · 1 abr')).toBeInTheDocument();
    expect(
      screen.getByText('Nenhum feedback textual registrado para esta sessão.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sessão 2')).toBeInTheDocument();
    expect(screen.getByText('Feedback ainda não disponível para esta sessão.')).toBeInTheDocument();
  });

  it('returns to the problem page when clicking Voltar', async () => {
    const user = userEvent.setup();
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: null,
      geral: null,
      sessoes: [],
    });

    renderPage();

    await screen.findByText('Nenhum feedback disponível para este problema ainda.');
    await user.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(await screen.findByText('Tela do Problema')).toBeInTheDocument();
  });

  it('shows only the latest change of each session, and nothing for unchanged sessions', async () => {
    const author = { id: 'prof-1', nome: 'Prof. Silva' };
    vi.mocked(feedbackService.getMyProblemFeedbacks).mockResolvedValueOnce({
      notaFinal: 8,
      geral: null,
      sessoes: [
        {
          sessaoId: 'sess-1',
          rotulo: 'Sessão 1',
          data: '01-11-2026',
          feedback: {
            id: 'fb-s1',
            autor: author,
            texto: 'Feedback da primeira sessão.',
            criadoEm: '2026-11-02T10:00:00Z',
            editadoEm: null,
            novo: false,
            nota: 9,
          },
          alteracaoNota: {
            justificativa: 'Segunda revisão da nota.',
            alteradaEm: '2026-11-27T15:30:00.000Z',
          },
        },
        {
          sessaoId: 'sess-2',
          rotulo: 'Sessão 2',
          data: '08-11-2026',
          feedback: {
            id: 'fb-s2',
            autor: author,
            texto: 'Feedback da segunda sessão.',
            criadoEm: '2026-11-09T10:00:00Z',
            editadoEm: null,
            novo: false,
            nota: 7,
          },
          alteracaoNota: null,
        },
      ],
    });

    renderPage();

    const notices = await screen.findAllByRole('region', { name: 'Alteração da nota' });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toHaveTextContent('Justificativa: Segunda revisão da nota.');
  });
});
