import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ExportConfigModal } from './ExportConfigModal';

describe('ExportConfigModal', () => {
  it('renders the default configuration under the format title', () => {
    render(<ExportConfigModal isOpen onClose={vi.fn()} onConfirm={vi.fn()} format="PDF" />);

    expect(screen.getByRole('heading', { level: 2, name: 'Exportar em PDF' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Nome e Matrícula' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('radio', { name: 'Apenas Matrícula' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('switch', { name: 'Feedbacks individuais' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('switch', { name: 'Marcações da sessão' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('calls onConfirm with default options when confirmed immediately', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ExportConfigModal isOpen onClose={vi.fn()} onConfirm={onConfirm} format="PDF" />);

    await user.click(screen.getByRole('button', { name: 'Confirmar Exportação' }));

    expect(onConfirm.mock.calls).toEqual([
      [{ ocultarNome: false, mostrarFeedBack: true, mostrarMarcacoes: true }],
    ]);
  });

  it('confirms the chosen identification with the sections toggled off', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ExportConfigModal isOpen onClose={vi.fn()} onConfirm={onConfirm} format="XLSX" />);

    await user.click(screen.getByRole('radio', { name: 'Apenas Matrícula' }));
    await user.click(screen.getByRole('switch', { name: 'Feedbacks individuais' }));
    await user.click(screen.getByRole('switch', { name: 'Marcações da sessão' }));

    await user.click(screen.getByRole('button', { name: 'Confirmar Exportação' }));

    expect(onConfirm.mock.calls).toEqual([
      [{ ocultarNome: true, mostrarFeedBack: false, mostrarMarcacoes: false }],
    ]);
  });

  it.each(['Cancelar', 'Fechar'])('calls onClose when clicking the %s button', async (name) => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ExportConfigModal isOpen onClose={onClose} onConfirm={vi.fn()} format="PDF" />);

    await user.click(screen.getByRole('button', { name }));
    expect(onClose.mock.calls).toEqual([[expect.objectContaining({ type: 'click' })]]);
  });

  it('disables actions when isLoading is true', () => {
    render(
      <ExportConfigModal isOpen onClose={vi.fn()} onConfirm={vi.fn()} format="PDF" isLoading />,
    );

    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Confirmar Exportação' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Feedbacks individuais' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Marcações da sessão' })).toBeDisabled();
  });
});
