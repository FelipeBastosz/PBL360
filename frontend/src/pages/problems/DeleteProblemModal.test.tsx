import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ProblemDeletionImpact } from '@/types/problem';
import { DeleteProblemModal } from './DeleteProblemModal';

const blockedImpact: ProblemDeletionImpact = {
  sessoes: 3,
  avaliacoes: 12,
  notas: 24,
  feedbacks: 5,
};

const zeroImpact: ProblemDeletionImpact = {
  sessoes: 0,
  avaliacoes: 0,
  notas: 0,
  feedbacks: 0,
};

describe('DeleteProblemModal', () => {
  it('does not render when isOpen is false', () => {
    render(
      <DeleteProblemModal
        problemTitle="Problema 1"
        impact={zeroImpact}
        isOpen={false}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('when the problem has linked sessions', () => {
    const renderBlocked = (onCancel = vi.fn()) =>
      render(
        <DeleteProblemModal
          problemTitle="Problema 1 - Diagnóstico"
          impact={blockedImpact}
          isOpen={true}
          isLoading={false}
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );

    it('renders the blocked heading for the problem', () => {
      renderBlocked();

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Não é possível excluir o problema' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Problema 1 - Diagnóstico')).toBeInTheDocument();
    });

    it('lists the linked records blocking the deletion', () => {
      renderBlocked();

      expect(screen.getByText(/3 sessões/i)).toBeInTheDocument();
      expect(screen.getByText(/12 avaliações/i)).toBeInTheDocument();
      expect(screen.getByText(/24 notas/i)).toBeInTheDocument();
    });

    it('does not offer the delete confirmation', () => {
      renderBlocked();

      expect(
        screen.queryByRole('button', { name: 'Sim, excluir problema' }),
      ).not.toBeInTheDocument();
    });

    it('closes through the Entendi button', async () => {
      const user = userEvent.setup();
      const onCancel = vi.fn();
      renderBlocked(onCancel);

      const entendiBtn = screen.getByRole('button', { name: 'Entendi' });
      expect(entendiBtn).toBeInTheDocument();
      await user.click(entendiBtn);
      expect(onCancel).toHaveBeenCalledOnce();
    });
  });

  it('renders blocked modal when problem has general attachments even with zero sessions', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    const { rerender } = render(
      <DeleteProblemModal
        problemTitle="Problema 1 - Com Anexos"
        impact={{ ...zeroImpact, anexosGerais: 2 }}
        isOpen={true}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Não é possível excluir o problema' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/2 anexos gerais vinculados/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sim, excluir problema' })).not.toBeInTheDocument();

    rerender(
      <DeleteProblemModal
        problemTitle="Problema 1 - Com Anexo"
        impact={{ ...zeroImpact, anexosGerais: 1 }}
        isOpen={true}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText(/1 anexo geral vinculado/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Entendi' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('confirms the deletion of a problem without sessions', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <DeleteProblemModal
        problemTitle="Problema 2 - Sem Sessões"
        impact={zeroImpact}
        isOpen={true}
        isLoading={false}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Excluir problema?' })).toBeInTheDocument();
    expect(screen.getByText('Problema 2 - Sem Sessões')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Atenção: esta ação é irreversível e excluirá permanentemente este problema da turma.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sim, excluir problema' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('renders loading feedback when impact data is null', () => {
    render(
      <DeleteProblemModal
        problemTitle="Problema 1"
        impact={null}
        isOpen={true}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByText('Carregando impacto da exclusão...')).toBeInTheDocument();
  });

  it('cancels from the cancel link as well as the close icon', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <DeleteProblemModal
        problemTitle="Problema 1"
        impact={zeroImpact}
        isOpen={true}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel.mock.calls).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Fechar confirmação' }));
    expect(onCancel.mock.calls).toHaveLength(2);
  });

  it('calls onCancel when Escape key is pressed', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <DeleteProblemModal
        problemTitle="Problema 1"
        impact={blockedImpact}
        isOpen={true}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    await user.keyboard('{Escape}');
    expect(onCancel.mock.calls).toHaveLength(1);
  });

  it('shows the contextual error alert when errorMessage is provided', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();

    render(
      <DeleteProblemModal
        problemTitle="Problema 1"
        impact={zeroImpact}
        isOpen={true}
        isLoading={false}
        errorMessage="Não é possível excluir: existem 2 sessões e 1 feedback vinculados a este problema."
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Não é possível excluir o problema' }),
    ).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(
      'Não é possível excluir: existem 2 sessões e 1 feedback vinculados a este problema.',
    );
    expect(screen.queryByRole('button', { name: 'Sim, excluir problema' })).not.toBeInTheDocument();

    const entendiBtn = screen.getByRole('button', { name: 'Entendi' });
    await user.click(entendiBtn);
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
