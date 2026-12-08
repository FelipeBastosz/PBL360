import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearUserPhotoCache } from '@/hooks/useUserPhoto';
import { ApiError } from '@/services/apiError';
import { userService } from '@/services/user.service';
import type { SessionGeneralEvaluation } from '@/types/session';
import { ProfessorEvaluationSummary } from './ProfessorEvaluationSummary';

vi.mock('@/services/user.service', () => ({
  userService: { getPhoto: vi.fn() },
}));

const mockEvaluation: SessionGeneralEvaluation = {
  id: 'eval-1',
  texto: 'Bom progresso geral na sessão.',
  autor: { id: 'prof-1', nome: 'Prof. Carlos' },
  criadoEm: '2026-04-12T10:00:00Z',
  editadoEm: null,
};

describe('ProfessorEvaluationSummary', () => {
  beforeEach(() => {
    clearUserPhotoCache();
    vi.mocked(userService.getPhoto).mockRejectedValue(new ApiError(404, ['Foto não encontrada.']));
  });

  it('shows the photo of the author to another tutor', async () => {
    vi.mocked(userService.getPhoto).mockResolvedValue(new Blob(['photo'], { type: 'image/png' }));
    render(
      <ProfessorEvaluationSummary
        evaluation={mockEvaluation}
        isAuthor={false}
        canEdit={false}
        onOpenModal={vi.fn()}
      />,
    );

    expect(await screen.findByRole('img', { name: 'Foto de Prof. Carlos' })).toBeInTheDocument();
  });

  it('renders the evaluation summary by its author', () => {
    render(
      <ProfessorEvaluationSummary
        evaluation={mockEvaluation}
        isAuthor={true}
        canEdit={true}
        onOpenModal={vi.fn()}
      />,
    );

    expect(screen.getByText('Prof. Carlos')).toBeInTheDocument();
    expect(screen.getByText('(você)')).toBeInTheDocument();
    expect(screen.getByText('Bom progresso geral na sessão.')).toBeInTheDocument();
  });

  describe('when canEdit is true', () => {
    const renderEditable = (onOpenModal = vi.fn()) =>
      render(
        <ProfessorEvaluationSummary
          evaluation={mockEvaluation}
          isAuthor={true}
          canEdit={true}
          onOpenModal={onOpenModal}
        />,
      );

    it('opens the modal from the edit button', async () => {
      const user = userEvent.setup();
      const onOpenModal = vi.fn();
      renderEditable(onOpenModal);

      await user.click(screen.getByRole('button', { name: 'Editar feedback geral' }));
      expect(onOpenModal.mock.calls).toEqual([[expect.objectContaining({ type: 'click' })]]);
    });

    it('opens the modal from the text preview', async () => {
      const user = userEvent.setup();
      const onOpenModal = vi.fn();
      renderEditable(onOpenModal);

      await user.click(screen.getByText('Bom progresso geral na sessão.'));
      expect(onOpenModal.mock.calls).toEqual([[expect.objectContaining({ type: 'click' })]]);
    });
  });

  it('does not render edit button when canEdit is false', () => {
    render(
      <ProfessorEvaluationSummary
        evaluation={mockEvaluation}
        isAuthor={false}
        canEdit={false}
        onOpenModal={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Editar feedback geral' })).not.toBeInTheDocument();
  });
});
