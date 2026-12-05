import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmationModal } from './ConfirmationModal';

describe('ConfirmationModal', () => {
  it('does not render when isOpen is false', () => {
    render(
      <ConfirmationModal
        isOpen={false}
        title="Confirmar Envio"
        description="Esta ação não pode ser desfeita"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  function renderOpenModal(onConfirm = vi.fn(), onClose = vi.fn()) {
    render(
      <ConfirmationModal
        isOpen={true}
        title="Confirmar envio da avaliação?"
        description="Após o envio definitivo, não será possível alterar as notas."
        confirmLabel="Confirmar Envio"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
  }

  it('renders the dialog with its title and description', () => {
    renderOpenModal();

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Confirmar envio da avaliação?')).toBeInTheDocument();
    expect(
      screen.getByText('Após o envio definitivo, não será possível alterar as notas.'),
    ).toBeInTheDocument();
  });

  it('calls onConfirm from the confirm button', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    renderOpenModal(onConfirm, onClose);

    await user.click(screen.getByRole('button', { name: 'Confirmar Envio' }));

    expect(onConfirm.mock.calls).toHaveLength(1);
    expect(onClose.mock.calls).toHaveLength(0);
  });

  it.each(['Cancelar', 'Fechar confirmação'])('calls onClose from the %s button', async (name) => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    renderOpenModal(onConfirm, onClose);

    await user.click(screen.getByRole('button', { name }));

    expect(onClose.mock.calls).toHaveLength(1);
    expect(onConfirm.mock.calls).toHaveLength(0);
  });
});
