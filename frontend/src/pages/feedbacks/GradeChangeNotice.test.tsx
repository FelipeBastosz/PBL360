import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GradeChangeNotice } from './GradeChangeNotice';

describe('GradeChangeNotice', () => {
  it('renders nothing when the grade was never changed', () => {
    const { container } = render(<GradeChangeNotice alteracao={null} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the date and the justification of the latest change', () => {
    render(
      <GradeChangeNotice
        alteracao={{
          justificativa: 'Revisão da participação na sessão.',
          alteradaEm: '2026-10-02T15:30:00.000Z',
        }}
      />,
    );

    const notice = screen.getByRole('region', { name: 'Alteração da nota' });
    expect(notice).toHaveTextContent('Nota alterada pelo professor em 02/10/2026');
    expect(notice).toHaveTextContent('Justificativa: Revisão da participação na sessão.');
  });

  it('tells the student when the change has no justification', () => {
    render(
      <GradeChangeNotice alteracao={{ justificativa: '  ', alteradaEm: '2026-10-02T15:30:00Z' }} />,
    );

    expect(
      screen.getByText('O professor não registrou justificativa para esta alteração.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Justificativa:/)).not.toBeInTheDocument();
  });
});
