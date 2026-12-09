import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionService } from '@/services/session.service';
import type { SessionGeneralEvaluation } from '@/types/session';
import { SessionGeneralEvaluationModal } from './SessionGeneralEvaluationModal';

vi.mock('@/services/session.service', () => ({
  sessionService: {
    saveGeneralEvaluation: vi.fn(),
  },
}));

const mockNotify = vi.fn();
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: mockNotify }),
}));

const mockEvaluation: SessionGeneralEvaluation = {
  id: 'eval-1',
  texto: 'Participação ativa da turma no fechamento.',
  autor: { id: 'prof-1', nome: 'Prof. Carlos' },
  criadoEm: '2026-04-12T10:00:00Z',
  editadoEm: '2026-04-12T11:30:00Z',
};

describe('SessionGeneralEvaluationModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('without an existing evaluation', () => {
    const renderEmpty = () =>
      render(
        <SessionGeneralEvaluationModal
          isOpen={true}
          onClose={vi.fn()}
          sessionId="sess-1"
          existingEvaluation={null}
          onSaved={vi.fn()}
        />,
      );

    it('renders the modal heading with its description', () => {
      renderEmpty();

      expect(screen.getByRole('heading', { name: 'Feedback Geral da Sessão' })).toBeInTheDocument();
      expect(
        screen.getByText('Consolidado de feedback para todos os alunos na sessão'),
      ).toBeInTheDocument();
    });

    it('renders the empty comment form with its actions', () => {
      renderEmpty();

      expect(screen.getByLabelText(/Comentário Geral/)).toBeInTheDocument();
      expect(screen.getByText('0 / 2000')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    });
  });

  it('prefills the existing evaluation with its last edit timestamp', () => {
    render(
      <SessionGeneralEvaluationModal
        isOpen={true}
        onClose={vi.fn()}
        sessionId="sess-1"
        existingEvaluation={mockEvaluation}
        onSaved={vi.fn()}
      />,
    );

    const textarea = screen.getByLabelText(/Comentário Geral/);
    expect(textarea).toHaveValue('Participação ativa da turma no fechamento.');
    expect(screen.getByText(/Última edição:/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Excluir/i })).not.toBeInTheDocument();
  });

  it('removes the evaluation when saving it cleared to 0 characters', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onClose = vi.fn();
    vi.mocked(sessionService.saveGeneralEvaluation).mockResolvedValueOnce(null);

    render(
      <SessionGeneralEvaluationModal
        isOpen={true}
        onClose={onClose}
        sessionId="sess-1"
        existingEvaluation={mockEvaluation}
        onSaved={onSaved}
      />,
    );

    const textarea = screen.getByLabelText(/Comentário Geral/);
    await user.clear(textarea);
    expect(screen.getByText('0 / 2000')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect({
      saved: vi.mocked(sessionService.saveGeneralEvaluation).mock.calls,
      onSaved: onSaved.mock.calls,
      notified: mockNotify.mock.calls,
    }).toEqual({
      saved: [['sess-1', { texto: '' }]],
      onSaved: [[null]],
      notified: [[{ tone: 'success', message: 'Feedback geral removido com sucesso!' }]],
    });
  });

  it('saves the typed text through the API before closing', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onClose = vi.fn();
    vi.mocked(sessionService.saveGeneralEvaluation).mockResolvedValueOnce({
      ...mockEvaluation,
      texto: 'Novo parecer da turma.',
    });

    render(
      <SessionGeneralEvaluationModal
        isOpen={true}
        onClose={onClose}
        sessionId="sess-1"
        existingEvaluation={null}
        onSaved={onSaved}
      />,
    );

    const textarea = screen.getByLabelText(/Comentário Geral/);
    await user.type(textarea, 'Novo parecer da turma.');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(vi.mocked(sessionService.saveGeneralEvaluation).mock.calls).toEqual([
      ['sess-1', { texto: 'Novo parecer da turma.' }],
    ]);
    expect(onSaved.mock.calls).toEqual([[{ ...mockEvaluation, texto: 'Novo parecer da turma.' }]]);
  });

  it('displays API error on submission failure', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.saveGeneralEvaluation).mockRejectedValueOnce(
      new Error('Erro no servidor ao salvar feedback.'),
    );

    render(
      <SessionGeneralEvaluationModal
        isOpen={true}
        onClose={vi.fn()}
        sessionId="sess-1"
        existingEvaluation={null}
        onSaved={vi.fn()}
      />,
    );

    const textarea = screen.getByLabelText(/Comentário Geral/);
    await user.type(textarea, 'Texto de teste.');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Erro no servidor ao salvar feedback.')).toBeInTheDocument();
  });
});
