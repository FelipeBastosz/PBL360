import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { RoomTopActions } from './RoomTopActions';

describe('RoomTopActions', () => {
  it('shows the final report action next to the class link for a professor', () => {
    render(
      <MemoryRouter>
        <RoomTopActions isProfessor={true} roomId="room-123" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /relatório final/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /turma/i })).toBeInTheDocument();
  });

  it('hides the final report action from a student', () => {
    render(
      <MemoryRouter>
        <RoomTopActions isProfessor={false} roomId="room-123" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /turma/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /relatório final/i })).not.toBeInTheDocument();
  });

  it('links a student to their own evolution', () => {
    render(
      <MemoryRouter>
        <RoomTopActions isProfessor={false} roomId="room-123" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /minha evolução/i })).toHaveAttribute(
      'href',
      '/turmas/room-123/minha-evolucao',
    );
  });

  it('does not offer the student evolution to a professor', () => {
    render(
      <MemoryRouter>
        <RoomTopActions isProfessor={true} roomId="room-123" />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: /minha evolução/i })).not.toBeInTheDocument();
  });

  it('navigates to final report when clicking Relatório Final', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/turmas/room-123/problemas']}>
        <Routes>
          <Route
            path="/turmas/:id/problemas"
            element={<RoomTopActions isProfessor={true} roomId="room-123" />}
          />
          <Route path="/turmas/:id/relatorio-final" element={<p>Página do relatório final</p>} />
        </Routes>
      </MemoryRouter>,
    );

    const reportBtn = screen.getByRole('button', { name: /relatório final/i });
    await user.click(reportBtn);

    expect(screen.getByText('Página do relatório final')).toBeInTheDocument();
  });
});
