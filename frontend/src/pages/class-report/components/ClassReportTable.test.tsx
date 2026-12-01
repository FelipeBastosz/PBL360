import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ClassReportTable } from './ClassReportTable';
import type { ClassReportProblem, ClassReportStudent } from '@/types/class-report';

describe('ClassReportTable', () => {
  const mockProblemas: ClassReportProblem[] = [
    { id: 'prob-2', titulo: 'Problema 2 - Cardiopatia', ordem: 2 },
    { id: 'prob-1', titulo: 'Problema 1 - Prontuário', ordem: 1 },
  ];

  const mockAlunos: ClassReportStudent[] = [
    {
      id: 'student-1',
      nome: 'Ana Souza',
      matricula: '20260001',
      mediaGeral: 8.5,
      isParcial: false,
      notasProblemas: [
        { problemaId: 'prob-1', notaFinal: 7.0 },
        { problemaId: 'prob-2', notaFinal: 10.0 },
      ],
    },
    {
      id: 'student-2',
      nome: 'Bruno Lima',
      matricula: '20260002',
      mediaGeral: 0.0,
      isParcial: false,
      notasProblemas: [
        { problemaId: 'prob-1', notaFinal: 0.0 },
        { problemaId: 'prob-2', notaFinal: 6.9 },
      ],
    },
    {
      id: 'student-3',
      nome: 'Carlos Dias',
      matricula: null,
      mediaGeral: null,
      isParcial: true,
      notasProblemas: [
        { problemaId: 'prob-1', notaFinal: null },
        { problemaId: 'prob-2', notaFinal: null },
      ],
    },
  ];

  function renderTable() {
    return render(<ClassReportTable problemas={mockProblemas} alunos={mockAlunos} />);
  }

  async function hideNames() {
    const user = userEvent.setup();
    renderTable();
    const toggleSwitch = screen.getByRole('switch', { name: 'Ocultar nomes' });
    await user.click(toggleSwitch);
    return { user, toggleSwitch };
  }

  describe('column headers', () => {
    it('renders a single Aluno column without a Matrícula column', () => {
      renderTable();

      expect(screen.getByRole('columnheader', { name: /aluno/i })).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: /matrícula/i })).not.toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'Média Geral' })).toBeInTheDocument();
    });

    it('orders problem columns chronologically', () => {
      renderTable();

      const headerTexts = screen
        .getAllByRole('columnheader')
        .map((h) => h.textContent?.trim())
        .filter((text) => text?.startsWith('Problema'));

      expect(headerTexts).toEqual(['Problema 1 - Prontuário', 'Problema 2 - Cardiopatia']);
    });
  });

  describe('Ocultar nomes switch', () => {
    it('shows the ALUNO header by default', () => {
      renderTable();

      expect(screen.getByRole('columnheader', { name: 'ALUNO' })).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'MATRÍCULA' })).not.toBeInTheDocument();
    });

    it('shows student names instead of matriculas by default', () => {
      renderTable();

      expect(screen.getByText('Ana Souza')).toBeInTheDocument();
      expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
      expect(screen.getByText('Carlos Dias')).toBeInTheDocument();
      expect(screen.queryByText('20260001')).not.toBeInTheDocument();
    });

    it('switches the header to MATRÍCULA when hiding names', async () => {
      await hideNames();

      expect(screen.getByRole('columnheader', { name: 'MATRÍCULA' })).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'ALUNO' })).not.toBeInTheDocument();
    });

    it('shows matriculas instead of names when hiding names', async () => {
      await hideNames();

      expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument();
      expect(screen.getByText('20260001')).toBeInTheDocument();
      expect(screen.getByText('20260002')).toBeInTheDocument();
      expect(screen.getByText('Sem matrícula')).toBeInTheDocument();
    });

    it('restores student names when the switch is turned off again', async () => {
      const { user, toggleSwitch } = await hideNames();

      await user.click(toggleSwitch);

      expect(screen.getByRole('columnheader', { name: 'ALUNO' })).toBeInTheDocument();
      expect(screen.getByText('Ana Souza')).toBeInTheDocument();
    });
  });

  describe('grade formatting', () => {
    it('formats zero grades as a decimal zero', () => {
      renderTable();

      expect(screen.getAllByText('0,0')).toHaveLength(2);
    });

    it('formats null grades as an em-dash', () => {
      renderTable();

      expect(screen.getAllByText('—')).toHaveLength(3);
    });

    it('applies the success color to grades at or above seven', () => {
      renderTable();

      expect(screen.getByText('7,0')).toHaveClass('text-success');
      expect(screen.getByText('10,0')).toHaveClass('text-success');
    });

    it('applies the danger color to grades below seven', () => {
      renderTable();

      expect(screen.getByText('6,9')).toHaveClass('text-danger');
      expect(screen.getAllByText('0,0')[0]).toHaveClass('text-danger');
    });

    it('renders em-dash with text-muted neutral color for null grades', () => {
      renderTable();

      const dashCells = screen
        .getAllByRole('cell')
        .filter((c) => c.textContent?.trim() === '—')
        .map((c) => c.classList.contains('text-muted'));

      expect(dashCells).toEqual([true, true]);
    });
  });

  it('displays visual indicator for partial average (isParcial = true)', () => {
    render(<ClassReportTable problemas={mockProblemas} alunos={mockAlunos} />);

    expect(screen.getByText('Parcial')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Média parcial: faltam notas para compor a média final'),
    ).toBeInTheDocument();
  });

  it('shows empty message when no students are present', () => {
    render(<ClassReportTable problemas={mockProblemas} alunos={[]} />);

    expect(screen.getByText('Não há alunos vinculados a esta turma.')).toBeInTheDocument();
  });
});
