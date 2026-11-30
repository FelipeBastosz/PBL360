import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ReceivedSessionComponents } from '@/types/feedback';
import { EvaluationGradeCard } from './EvaluationGradeCard';

const selfAssessment: ReceivedSessionComponents = {
  modalidade: 'AUTOAVALIACAO',
  autoavaliacao: { nota: 8, situacao: 'AVALIADA' },
  pares: null,
};

const peers = (origem: 'FORMULARIO' | 'PLANNING_POKER'): ReceivedSessionComponents => ({
  modalidade: 'PARES',
  autoavaliacao: null,
  pares: { nota: 6.7, situacao: 'AVALIADA', origem },
});

describe('EvaluationGradeCard', () => {
  it('shows the evaluation type, the session and the grade instead of an author', () => {
    render(
      <EvaluationGradeCard avaliacoes={selfAssessment} nota={8} subtitle="Sessão 1 · 22 nov" />,
    );

    expect(screen.getByText('Autoavaliação')).toBeInTheDocument();
    expect(screen.getByText('Sessão 1 · 22 nov')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-nota')).toHaveTextContent('Nota 8,0');
    expect(screen.queryByText(/Comentário de/)).not.toBeInTheDocument();
  });

  it('labels peer form and Planning Poker grades', () => {
    const { rerender } = render(<EvaluationGradeCard avaliacoes={peers('FORMULARIO')} />);
    expect(screen.getByText('Avaliação entre pares')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-nota')).toHaveTextContent('Nota 6,7');

    rerender(<EvaluationGradeCard avaliacoes={peers('PLANNING_POKER')} />);
    expect(screen.getByText('Planning Poker')).toBeInTheDocument();
  });

  it('shows the tutor comment with the author in the footer', () => {
    render(
      <EvaluationGradeCard
        avaliacoes={selfAssessment}
        nota={9.5}
        feedback={{
          id: 'fb-1',
          autor: { id: 'prof-1', nome: 'Carlos Mendes' },
          texto: 'Boa reflexão sobre o próprio desempenho.',
          criadoEm: '2026-12-13T10:00:00Z',
          editadoEm: null,
          novo: true,
          nota: 9.5,
          avaliacoes: selfAssessment,
        }}
      />,
    );

    expect(screen.getByText('Boa reflexão sobre o próprio desempenho.')).toBeInTheDocument();
    expect(screen.getByText(/Comentário de Carlos Mendes/)).toBeInTheDocument();
    expect(screen.getByTestId('badge-novo')).toBeInTheDocument();
    expect(screen.getByTestId('feedback-nota')).toHaveTextContent('Nota 9,5');
  });
});
