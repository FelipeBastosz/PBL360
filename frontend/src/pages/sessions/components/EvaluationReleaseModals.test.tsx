import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SetDeadlineModal, ConfirmLockModal } from './EvaluationReleaseModals';

function renderDeadlineModal(onConfirm: (prazo: string | null) => void) {
  render(
    <SetDeadlineModal
      isOpen={true}
      type="autoavaliacao"
      isLoading={false}
      onConfirm={onConfirm}
      onCancel={vi.fn()}
    />,
  );
}

describe('EvaluationReleaseModals', () => {
  describe('SetDeadlineModal', () => {
    it('confirms without deadline when the fields are empty', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();

      render(
        <SetDeadlineModal
          isOpen={true}
          type="autoavaliacao"
          isLoading={false}
          onConfirm={onConfirm}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.getByRole('heading', { name: 'Liberar Autoavaliação' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Confirmar liberação' }));

      expect(onConfirm.mock.calls).toEqual([[null]]);
    });

    it('is a labelled dialog that can be closed from the close button', async () => {
      const user = userEvent.setup();
      const onCancel = vi.fn();

      render(
        <SetDeadlineModal
          isOpen={true}
          type="pares"
          isLoading={false}
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );

      expect(
        screen.getByRole('dialog', { name: 'Liberar Avaliação por pares' }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Fechar' }));
      expect(onCancel.mock.calls).toEqual([[expect.objectContaining({ type: 'click' })]]);
    });

    it('closes the deadline modal on Escape', async () => {
      const user = userEvent.setup();
      const onCancel = vi.fn();

      render(
        <SetDeadlineModal
          isOpen={true}
          type="autoavaliacao"
          isLoading={false}
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );

      await user.keyboard('{Escape}');
      expect(onCancel.mock.calls).toEqual([[]]);
    });

    it('shows mutual exclusivity warning when other evaluation is already active', () => {
      render(
        <SetDeadlineModal
          isOpen={true}
          type="pares"
          activeOtherType="autoavaliacao"
          isLoading={false}
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.getByText(/Autoavaliação/i, { selector: 'strong' })).toBeInTheDocument();

      expect(
        screen.getByText(/automaticamente desativada/i, { selector: 'strong' }),
      ).toBeInTheDocument();
    });
    it('masks the typed deadline as DD/MM/AAAA with HH:MM', async () => {
      const user = userEvent.setup();
      renderDeadlineModal(vi.fn());

      await user.type(screen.getByLabelText(/Data do prazo/), '15102026');
      await user.type(screen.getByLabelText(/Horário/), '1430');

      expect(screen.getByLabelText(/Data do prazo/)).toHaveValue('15/10/2026');
      expect(screen.getByLabelText(/Horário/)).toHaveValue('14:30');
    });

    it('sends the typed deadline as an ISO date', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();
      renderDeadlineModal(onConfirm);

      await user.type(screen.getByLabelText(/Data do prazo/), '15102026');
      await user.type(screen.getByLabelText(/Horário/), '1430');
      await user.click(screen.getByRole('button', { name: 'Confirmar liberação' }));

      expect(onConfirm.mock.calls).toEqual([[new Date(2026, 9, 15, 14, 30).toISOString()]]);
    });

    it('does not confirm an invalid deadline date', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();
      renderDeadlineModal(onConfirm);

      await user.type(screen.getByLabelText(/Data do prazo/), '31022026');
      await user.click(screen.getByRole('button', { name: 'Confirmar liberação' }));

      expect(
        screen.getByText('Informe uma data válida no formato DD/MM/AAAA.'),
      ).toBeInTheDocument();
      expect(onConfirm).not.toHaveBeenCalled();
    });
  });

  describe('ConfirmLockModal', () => {
    it('warns that existing submissions will be preserved when locking', async () => {
      const user = userEvent.setup();
      const onConfirm = vi.fn();

      render(
        <ConfirmLockModal
          isOpen={true}
          enviadas={5}
          isLoading={false}
          onConfirm={onConfirm}
          onCancel={vi.fn()}
        />,
      );

      expect(screen.getByText(/já enviaram suas respostas/i, { selector: 'p' })).toHaveTextContent(
        /5\s*alunos já enviaram suas respostas/i,
      );

      expect(screen.getByRole('dialog', { name: 'Desativar avaliações?' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Sim, desativar e bloquear' }));
      expect(onConfirm.mock.calls).toEqual([[expect.objectContaining({ type: 'click' })]]);
    });

    it('closes the lock modal on Escape', async () => {
      const user = userEvent.setup();
      const onCancel = vi.fn();

      render(
        <ConfirmLockModal
          isOpen={true}
          enviadas={0}
          isLoading={false}
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );

      await user.keyboard('{Escape}');
      expect(onCancel.mock.calls).toEqual([[]]);
    });
  });
});
