import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/contexts/ToastProvider';
import { useToast } from '@/hooks/useToast';
import { Toast } from './Toast';

function ToastTrigger() {
  const { notify } = useToast();
  return (
    <button
      type="button"
      onClick={() => notify({ tone: 'success', message: 'Turma atualizada com sucesso!' })}
    >
      Disparar aviso
    </button>
  );
}

describe('Toast', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders success, warning, and info tones as status notifications', () => {
    const onDismiss = vi.fn();
    render(
      <>
        <Toast id={1} tone="success" message="Salvo com sucesso" onDismiss={onDismiss} />
        <Toast id={2} tone="warning" message="Atenção ao prazo" onDismiss={onDismiss} />
        <Toast id={3} tone="info" message="Link copiado" onDismiss={onDismiss} />
      </>,
    );

    const statuses = screen.getAllByRole('status');
    expect(statuses).toHaveLength(3);
    expect(screen.getByText('Salvo com sucesso')).toBeInTheDocument();
    expect(screen.getByText('Atenção ao prazo')).toBeInTheDocument();
    expect(screen.getByText('Link copiado')).toBeInTheDocument();
  });

  it('renders error tone with alert role for assertive announcement', () => {
    render(<Toast id={4} tone="error" message="Falha ao salvar" onDismiss={vi.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao salvar');
  });

  it('calls onDismiss when the close button is clicked', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<Toast id={7} tone="success" message="Turma criada!" onDismiss={onDismiss} />);

    await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));

    expect(onDismiss).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('auto-dismisses after five seconds', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<Toast id={9} tone="info" message="Aviso temporário" onDismiss={onDismiss} />);

    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledWith(9);
  });

  it('displays and dismisses notifications through ToastProvider', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Disparar aviso' }));
    expect(screen.getByRole('status')).toHaveTextContent('Turma atualizada com sucesso!');

    await user.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
