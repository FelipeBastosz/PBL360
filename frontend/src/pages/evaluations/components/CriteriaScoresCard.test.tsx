import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CriteriaScoresCard } from './CriteriaScoresCard';

const mockCriteria = [
  { id: 'crit-1', nome: 'Comunicação', peso: 2, ordem: 1, notaMaxima: 10 },
  { id: 'crit-2', nome: 'Pontualidade', peso: 3, ordem: 2, notaMaxima: 10 },
];

describe('CriteriaScoresCard', () => {
  function renderWithoutRole() {
    render(
      <CriteriaScoresCard
        studentName="João Silva"
        criteria={mockCriteria}
        scores={{ 'crit-1': 8, 'crit-2': 6 }}
        onScoreChange={vi.fn()}
      />,
    );
  }

  it('renders the student name in the card title', () => {
    renderWithoutRole();

    expect(screen.getByText('Notas do aluno: João Silva')).toBeInTheDocument();
  });

  it('computes only the weighted criteria average for a student without a role', () => {
    renderWithoutRole();

    expect(screen.queryByText(/Papel:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Desempenho como/)).not.toBeInTheDocument();
    expect(screen.getByText('6,8')).toBeInTheDocument();
  });

  it('renders the role section for a student with a role', () => {
    render(
      <CriteriaScoresCard
        studentName="Maria Santos"
        papel="COORDENADOR"
        criteria={mockCriteria}
        scores={{ 'crit-1': 8, 'crit-2': 6 }}
        notaCargo={10}
        onScoreChange={vi.fn()}
        onCargoScoreChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Papel: Coordenador')).toBeInTheDocument();
    expect(screen.getByText('Desempenho como Coordenador')).toBeInTheDocument();
    expect(screen.getByText('Peso na fórmula (30%)')).toBeInTheDocument();
    expect(screen.getByText('7,8')).toBeInTheDocument();
  });

  it('defaults the role score to zero when notaCargo is not set', () => {
    render(
      <CriteriaScoresCard
        studentName="Maria Santos"
        papel="COORDENADOR"
        criteria={[{ id: 'crit-1', nome: 'Comunicação', peso: 1, ordem: 1, notaMaxima: 10 }]}
        scores={{ 'crit-1': 10 }}
        onScoreChange={vi.fn()}
        onCargoScoreChange={vi.fn()}
      />,
    );
    expect(screen.getByText('7,0')).toBeInTheDocument();
  });

  it('applies a custom formula weighting to the role section', () => {
    render(
      <CriteriaScoresCard
        studentName="Carlos Lima"
        papel="SECRETARIO_QUADRO"
        formula={{ criteriaWeight: 60, roleWeight: 40 }}
        criteria={mockCriteria}
        scores={{ 'crit-1': 8, 'crit-2': 6 }}
        notaCargo={10}
        onScoreChange={vi.fn()}
        onCargoScoreChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Papel: Secretário de Quadro')).toBeInTheDocument();
    expect(screen.getByText('Desempenho como Secretário de Quadro')).toBeInTheDocument();
    expect(screen.getByText('Peso na fórmula (40%)')).toBeInTheDocument();
    expect(screen.getByText('8,1')).toBeInTheDocument();
  });

  it('calls onCargoScoreChange when role score buttons are clicked', async () => {
    const user = userEvent.setup();
    const handleCargoChange = vi.fn();

    render(
      <CriteriaScoresCard
        studentName="Maria Santos"
        papel="COORDENADOR"
        criteria={mockCriteria}
        scores={{ 'crit-1': 8, 'crit-2': 6 }}
        notaCargo={5}
        onScoreChange={vi.fn()}
        onCargoScoreChange={handleCargoChange}
      />,
    );

    const increaseBtn = screen.getByRole('button', {
      name: 'Aumentar nota de Desempenho como Coordenador',
    });
    await user.click(increaseBtn);
    expect(handleCargoChange.mock.calls).toEqual([[6]]);
  });

  it('calls onCargoScoreChange when role score input is typed', async () => {
    const user = userEvent.setup();
    const handleCargoChange = vi.fn();

    render(
      <CriteriaScoresCard
        studentName="Maria Santos"
        papel="COORDENADOR"
        criteria={mockCriteria}
        scores={{ 'crit-1': 8, 'crit-2': 6 }}
        notaCargo={5}
        onScoreChange={vi.fn()}
        onCargoScoreChange={handleCargoChange}
      />,
    );

    const input = screen.getByRole('textbox', {
      name: 'Nota de Desempenho como Coordenador',
    });
    await user.clear(input);
    await user.type(input, '9');
    expect(handleCargoChange.mock.calls.at(-1)).toEqual([9]);
  });
});
