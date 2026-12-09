import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionService } from '@/services/session.service';
import type { Session } from '@/types/session';
import { SessionFormModal } from './SessionFormModal';

vi.mock('@/services/session.service', () => ({
  sessionService: {
    create: vi.fn(),
    update: vi.fn(),
  },
}));

describe('SessionFormModal', () => {
  const mockOnClose = vi.fn();
  const mockOnSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render when isOpen is false', () => {
    render(
      <SessionFormModal
        isOpen={false}
        roomId="room-1"
        problemId="prob-1"
        onClose={mockOnClose}
        onSuccess={mockOnSuccess}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows validation errors when submitting with empty required fields', async () => {
    const user = userEvent.setup();

    render(
      <SessionFormModal
        isOpen={true}
        roomId="room-1"
        problemId="prob-1"
        onClose={mockOnClose}
        onSuccess={mockOnSuccess}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Criar sessão' }));

    expect(screen.getByText('O título da sessão é obrigatório.')).toBeInTheDocument();
    expect(screen.getByText('A data da sessão é obrigatória.')).toBeInTheDocument();
    expect(sessionService.create).not.toHaveBeenCalled();
  });

  it('creates the session sending the date as DD-MM-AAAA', async () => {
    const user = userEvent.setup();
    const createdSession: Session = {
      id: 'sess-10',
      titulo: 'Sessão 2',
      descricao: 'Fechamento',
      data: '20-10-2026',
      ordem: 2,
      status: 'agendada',
    };
    vi.mocked(sessionService.create).mockResolvedValue(createdSession);

    render(
      <SessionFormModal
        isOpen={true}
        roomId="room-1"
        problemId="prob-1"
        onClose={mockOnClose}
        onSuccess={mockOnSuccess}
      />,
    );

    await user.type(screen.getByLabelText('Título da Sessão'), 'Sessão 2');
    await user.type(screen.getByLabelText('Descrição da Sessão'), 'Fechamento');
    await user.type(screen.getByLabelText('Data da Sessão'), '20102026');

    await user.click(screen.getByRole('button', { name: 'Criar sessão' }));

    await waitFor(() => expect(mockOnSuccess.mock.calls).toEqual([[createdSession]]));
    expect(vi.mocked(sessionService.create).mock.calls).toEqual([
      ['room-1', 'prob-1', { titulo: 'Sessão 2', descricao: 'Fechamento', data: '20-10-2026' }],
    ]);
  });

  it('rejects a date that does not exist', async () => {
    const user = userEvent.setup();
    render(
      <SessionFormModal
        isOpen={true}
        roomId="room-1"
        problemId="prob-1"
        onClose={mockOnClose}
        onSuccess={mockOnSuccess}
      />,
    );

    await user.type(screen.getByLabelText('Título da Sessão'), 'Sessão 2');
    await user.type(screen.getByLabelText('Data da Sessão'), '31042026');
    await user.click(screen.getByRole('button', { name: 'Criar sessão' }));

    expect(screen.getByText('Informe uma data válida no formato DD/MM/AAAA.')).toBeInTheDocument();
    expect(sessionService.create).not.toHaveBeenCalled();
  });

  describe('when editing a session', () => {
    const session: Session = {
      id: 'sess-3',
      titulo: 'Sessão 3',
      descricao: null,
      data: '05-11-2026',
      ordem: 3,
      status: 'agendada',
    };
    const renderEditing = () =>
      render(
        <SessionFormModal
          isOpen={true}
          roomId="room-1"
          problemId="prob-1"
          initialData={session}
          onClose={mockOnClose}
          onSuccess={mockOnSuccess}
        />,
      );

    it('shows the API date as DD/MM/AAAA', () => {
      renderEditing();

      expect(screen.getByLabelText('Data da Sessão')).toHaveValue('05/11/2026');
    });

    it('sends the date back as DD-MM-AAAA', async () => {
      const user = userEvent.setup();
      vi.mocked(sessionService.update).mockResolvedValue(session);
      renderEditing();

      await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      await waitFor(() =>
        expect(vi.mocked(sessionService.update).mock.calls).toEqual([
          [
            'room-1',
            'prob-1',
            'sess-3',
            { titulo: 'Sessão 3', descricao: null, data: '05-11-2026' },
          ],
        ]),
      );
    });
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();

    render(
      <SessionFormModal
        isOpen={true}
        roomId="room-1"
        problemId="prob-1"
        onClose={mockOnClose}
        onSuccess={mockOnSuccess}
      />,
    );

    await user.keyboard('{Escape}');
    expect(mockOnClose.mock.calls).toEqual([[]]);
  });
});
