import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { SessionDeletionImpact } from '@/types/session';
import { DeleteSessionModal } from './DeleteSessionModal';

const mockImpact: SessionDeletionImpact = {
  podeExcluir: true,
  papeis: 3,
  chamada: 12,
  avaliacoes: 8,
  observacoes: 0,
  feedbacks: 0,
};

const clickEvent = expect.objectContaining({ type: 'click' });

describe('DeleteSessionModal', () => {
  it('does not render when isOpen is false', () => {
    render(
      <DeleteSessionModal
        sessionTitle="Sessão 1"
        impact={mockImpact}
        isOpen={false}
        isLoading={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('when open', () => {
    const renderOpen = () =>
      render(
        <DeleteSessionModal
          sessionTitle="Sessão 1 - Abertura"
          impact={mockImpact}
          isOpen={true}
          isLoading={false}
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
        />,
      );

    it('renders the dialog titled with the session name', () => {
      renderOpen();

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Excluir sessão?' })).toBeInTheDocument();
      expect(screen.getByText('Sessão 1 - Abertura')).toBeInTheDocument();
    });

    it('lists the impact counts of the deletion', () => {
      renderOpen();

      expect(screen.getByText(/3 papéis atribuídos/i)).toBeInTheDocument();
      expect(screen.getByText(/12 registros de chamada/i)).toBeInTheDocument();
      expect(screen.getByText(/8 avaliações/i)).toBeInTheDocument();
    });
  });

  it('calls onConfirm when clicking confirm button', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <DeleteSessionModal
        sessionTitle="Sessão 1"
        impact={mockImpact}
        isOpen={true}
        isLoading={false}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Sim, excluir sessão' }));
    expect(onConfirm.mock.calls).toEqual([[clickEvent]]);
  });

  it.each(['Cancelar', 'Fechar confirmação'])(
    'calls onCancel when clicking the %s button',
    async (buttonName) => {
      const user = userEvent.setup();
      const onCancel = vi.fn();

      render(
        <DeleteSessionModal
          sessionTitle="Sessão 1"
          impact={mockImpact}
          isOpen={true}
          isLoading={false}
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );

      await user.click(screen.getByRole('button', { name: buttonName }));
      expect(onCancel.mock.calls).toEqual([[clickEvent]]);
    },
  );

  it('cancels on Escape unless the deletion is in progress', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const props = { sessionTitle: 'Sessão 1', impact: mockImpact, isOpen: true };

    const { rerender } = render(
      <DeleteSessionModal {...props} isLoading={true} onConfirm={vi.fn()} onCancel={onCancel} />,
    );
    await user.keyboard('{Escape}');
    expect(onCancel).not.toHaveBeenCalled();

    rerender(
      <DeleteSessionModal {...props} isLoading={false} onConfirm={vi.fn()} onCancel={onCancel} />,
    );
    await user.keyboard('{Escape}');
    expect(onCancel.mock.calls).toEqual([[]]);
  });

  describe('with an errorMessage', () => {
    const errorMessage =
      'Não é possível excluir: existem 3 feedbacks e 5 avaliações vinculados a esta sessão.';
    const renderBlocked = (onCancel = vi.fn()) =>
      render(
        <DeleteSessionModal
          sessionTitle="Sessão 1"
          impact={mockImpact}
          isOpen={true}
          isLoading={false}
          errorMessage={errorMessage}
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );

    it('renders the contextual error alert instead of the confirm button', () => {
      renderBlocked();

      expect(
        screen.getByRole('heading', { name: 'Não é possível excluir a sessão' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(errorMessage);
      expect(screen.queryByRole('button', { name: 'Sim, excluir sessão' })).not.toBeInTheDocument();
    });

    it('closes through the Entendi button', async () => {
      const user = userEvent.setup();
      const onCancel = vi.fn();
      renderBlocked(onCancel);

      await user.click(screen.getByRole('button', { name: 'Entendi' }));
      expect(onCancel.mock.calls).toEqual([[clickEvent]]);
    });
  });
});
