import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionService } from '@/services/session.service';
import type { SessionGeneralEvaluation } from '@/types/session';
import { SessionGeneralEvaluationCard } from './SessionGeneralEvaluationCard';

vi.mock('@/services/session.service', () => ({
  sessionService: {
    getGeneralEvaluations: vi.fn(),
    saveGeneralEvaluation: vi.fn(),
  },
}));

const mockNotify = vi.fn();
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: mockNotify }),
}));

let mockUser = { id: 'prof-1', nome: 'Prof. Carlos', tipo: 'PROFESSOR' };
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: mockUser }),
}));

const mockEvaluation: SessionGeneralEvaluation = {
  id: 'eval-1',
  texto: 'Excelente dinâmica e participação coletiva.',
  autor: { id: 'prof-1', nome: 'Prof. Carlos' },
  criadoEm: '2026-04-12T10:00:00Z',
  editadoEm: '2026-04-12T11:30:00Z',
};

describe('SessionGeneralEvaluationCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { id: 'prof-1', nome: 'Prof. Carlos', tipo: 'PROFESSOR' };
  });

  it('invites the professor to register the first feedback', async () => {
    vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([]);

    render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={true} />);

    expect(await screen.findByText('Feedback Geral da Sessão')).toBeInTheDocument();
    expect(
      screen.getByText('Nenhum feedback geral registrado para a turma ainda.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar feedback' })).toBeInTheDocument();
  });

  it('applies custom className to root container', async () => {
    vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([]);

    const { container } = render(
      <SessionGeneralEvaluationCard
        sessionId="sess-1"
        isProfessor={true}
        className="lg:col-span-2"
      />,
    );

    expect(await screen.findByText('Feedback Geral da Sessão')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('lg:col-span-2');
  });

  it('opens registration modal when clicking register button', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([]);

    render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={true} />);

    const registerBtn = await screen.findByRole('button', { name: 'Registrar feedback' });
    await user.click(registerBtn);

    expect(
      await screen.findByText('Consolidado de feedback para todos os alunos na sessão'),
    ).toBeInTheDocument();
  });

  it('shows the summary as editable to its author', async () => {
    vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([mockEvaluation]);

    render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={true} />);

    expect(
      await screen.findByText('Excelente dinâmica e participação coletiva.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Prof. Carlos')).toBeInTheDocument();
    expect(screen.getByText('(você)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar feedback geral' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Registrar meu feedback' }),
    ).not.toBeInTheDocument();
  });

  describe('for a co-tutor', () => {
    beforeEach(() => {
      mockUser = { id: 'prof-cotutor-2', nome: 'Profa. Fernanda', tipo: 'PROFESSOR' };
      vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([mockEvaluation]);
    });

    it('shows the other tutor feedback without the edit button', async () => {
      render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={true} />);

      expect(
        await screen.findByText('Excelente dinâmica e participação coletiva.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Editar feedback geral' }),
      ).not.toBeInTheDocument();
    });

    it('opens the modal to register their own feedback', async () => {
      const user = userEvent.setup();
      render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={true} />);

      await user.click(await screen.findByRole('button', { name: 'Registrar meu feedback' }));

      expect(
        await screen.findByText('Consolidado de feedback para todos os alunos na sessão'),
      ).toBeInTheDocument();
    });
  });

  it('renders unavailable notice for student when no evaluation exists', async () => {
    mockUser = { id: 'student-1', nome: 'Aluno João', tipo: 'ALUNO' };
    vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([]);

    render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={false} />);

    expect(
      await screen.findByText('O feedback geral da sessão ainda não está disponível.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Registrar/i })).not.toBeInTheDocument();
  });

  it('renders read-only evaluation for student without edit buttons', async () => {
    mockUser = { id: 'student-1', nome: 'Aluno João', tipo: 'ALUNO' };
    vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([mockEvaluation]);

    render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={false} />);

    expect(
      await screen.findByText('Excelente dinâmica e participação coletiva.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Prof. Carlos')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/i })).not.toBeInTheDocument();
  });

  it('recovers from a fetch failure through Tentar novamente', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getGeneralEvaluations)
      .mockRejectedValueOnce(new Error('Falha ao conectar com o servidor.'))
      .mockResolvedValueOnce([mockEvaluation]);

    render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={true} />);

    expect(await screen.findByText('Falha ao conectar com o servidor.')).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: 'Tentar novamente' });
    await user.click(retryBtn);

    expect(
      await screen.findByText('Excelente dinâmica e participação coletiva.'),
    ).toBeInTheDocument();
  });

  it('restores empty state when author clears existing session general feedback to 0 characters', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getGeneralEvaluations).mockResolvedValueOnce([mockEvaluation]);
    vi.mocked(sessionService.saveGeneralEvaluation).mockResolvedValueOnce(null);

    render(<SessionGeneralEvaluationCard sessionId="sess-1" isProfessor={true} />);

    expect(
      await screen.findByText('Excelente dinâmica e participação coletiva.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar feedback geral' }));
    const textarea = await screen.findByLabelText(/Comentário Geral/);
    await user.clear(textarea);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(
      await screen.findByText('Nenhum feedback geral registrado para a turma ainda.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Registrar feedback' })).toBeInTheDocument();
    expect(vi.mocked(sessionService.saveGeneralEvaluation).mock.calls).toEqual([
      ['sess-1', { texto: '' }],
    ]);
  });
});
