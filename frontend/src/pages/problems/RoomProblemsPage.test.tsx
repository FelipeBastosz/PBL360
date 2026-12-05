import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/authContext';
import { ApiError } from '@/services/apiError';
import { conversationService } from '@/services/conversation.service';
import { roomService } from '@/services/room.service';
import { problemService } from '@/services/problem.service';
import type { UserResponse } from '@/types/auth';
import type { Problem } from '@/types/problem';
import type { Room } from '@/types/room';
import RoomProblemsPage from './RoomProblemsPage';

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({
    notify: vi.fn(),
  }),
}));

vi.mock('@/services/room.service', () => ({
  roomService: {
    getById: vi.fn(),
    listMyRooms: vi.fn(),
  },
}));

vi.mock('@/services/conversation.service', () => ({
  conversationService: {
    listForRoom: vi.fn(),
  },
}));

vi.mock('@/services/problem.service', () => ({
  problemService: {
    list: vi.fn(),
  },
}));

const mockTeacher: UserResponse = {
  id: '1',
  nome: 'Professor Fulano',
  email: 'prof@test.com',
  tipo: 'PROFESSOR',
  matricula: null,
  possuiFoto: false,
  ativo: true,
  criadoEm: '2026-01-01',
};

const mockStudent: UserResponse = {
  id: '2',
  nome: 'Aluno Ciclano',
  email: 'aluno@test.com',
  tipo: 'ALUNO',
  matricula: '123456',
  possuiFoto: false,
  ativo: true,
  criadoEm: '2026-01-01',
};

const mockRoom: Room = {
  id: 'room-1',
  nome: 'MI - Algoritmos - TP02',
  codigoDisciplina: 'EXA801',
  codigoSala: 'aB7kP2x9',
  semestre: '2026.2',
  ativo: true,
  criadoEm: '2026-01-01T00:00:00.000Z',
  professorResponsavelId: '1',
};

const mockProblem: Problem = {
  id: 'prob-1',
  salaId: 'room-1',
  titulo: 'Problema 1 - Introdução',
  descricao: null,
  ordem: 1,
  dataInicio: null,
  dataFim: null,
  tabelaId: null,
  autoavaliacaoLiberada: false,
  avaliacaoEntreParesLiberada: false,
  liberadoEm: null,
  prazoAutoavaliacao: null,
  criadoPor: 'tutor-1',
  criadoEm: '2026-01-01',
  atualizadoEm: '2026-01-01',
};

function renderComponent(user: UserResponse = mockTeacher) {
  return render(
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: true,
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={['/turmas/room-1/problemas']}>
        <Routes>
          <Route path="/turmas/:id/problemas" element={<RoomProblemsPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('RoomProblemsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(roomService.getById).mockResolvedValue(mockRoom);
    vi.mocked(problemService.list).mockResolvedValue([]);
    vi.mocked(conversationService.listForRoom).mockResolvedValue([]);
    vi.mocked(roomService.listMyRooms).mockResolvedValue([
      { salaId: 'room-1', nome: 'MI - Algoritmos - TP02', semestre: '2026.2', totalAlunos: 3 },
    ]);
  });

  it.each([
    ['professor', mockTeacher],
    ['student', mockStudent],
  ])('offers the room chat to a %s', async (_role, user) => {
    renderComponent(user);

    expect(
      await screen.findByRole('button', { name: 'Abrir conversas' }, { timeout: 3000 }),
    ).toBeInTheDocument();
    await waitFor(() => expect(conversationService.listForRoom).toHaveBeenCalledWith('room-1'));
  });

  describe('when user is a professor', () => {
    it('renders the room header with the class code', async () => {
      renderComponent(mockTeacher);

      expect(await screen.findByText('MI - Algoritmos')).toBeInTheDocument();
      expect(screen.getByText('TP02')).toBeInTheDocument();
    });

    it('renders the top action cards above the empty state', async () => {
      renderComponent(mockTeacher);

      expect(await screen.findByRole('button', { name: /relatório final/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /participantes da turma/i })).toBeInTheDocument();
      expect(screen.getByText('Nenhum problema cadastrado nesta turma.')).toBeInTheDocument();
    });

    it('opens the problem actions from the fab menu', async () => {
      renderComponent(mockTeacher);

      const fab = await screen.findByRole('button', { name: /ações de problema/i });
      expect(fab).toBeInTheDocument();

      await userEvent.click(fab);
      expect(screen.getByRole('button', { name: 'Criar novo problema' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Editar um problema' })).toBeInTheDocument();
    });
    it('renders problem cards when room has problems', async () => {
      const mockProblems = [
        {
          id: 'prob-1',
          salaId: 'room-1',
          titulo: 'Problema 1 - Introdução',
          descricao: null,
          ordem: 1,
          dataInicio: null,
          dataFim: null,
          tabelaId: null,
          autoavaliacaoLiberada: true,
          avaliacaoEntreParesLiberada: false,
          liberadoEm: null,
          prazoAutoavaliacao: null,
          criadoPor: 'tutor-1',
          criadoEm: '2026-01-01',
          atualizadoEm: '2026-01-01',
        },
      ];
      vi.mocked(problemService.list).mockResolvedValue(mockProblems);

      renderComponent(mockTeacher);

      expect(await screen.findByText('Problema 1 - Introdução')).toBeInTheDocument();
      expect(screen.queryByText('Nenhum problema cadastrado nesta turma.')).not.toBeInTheDocument();
    });
  });

  describe('when user is a student', () => {
    beforeEach(() => {
      vi.mocked(roomService.listMyRooms).mockResolvedValue([
        { salaId: 'room-1', nome: 'MI - Algoritmos - TP02', semestre: '2026.2', totalAlunos: 3 },
      ]);
    });

    it('lists the room problems like the tutor', async () => {
      vi.mocked(problemService.list).mockResolvedValue([mockProblem]);
      renderComponent(mockStudent);

      expect(await screen.findByText('MI - Algoritmos')).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: /Problema 1 - Introdução/ })).toHaveAttribute(
        'href',
        '/turmas/room-1/problemas/prob-1',
      );
      expect(screen.getByRole('link', { name: /participantes da turma/i })).toBeInTheDocument();
    });

    it('hides the tutor actions from the student', async () => {
      vi.mocked(problemService.list).mockResolvedValue([mockProblem]);
      renderComponent(mockStudent);

      await screen.findByRole('link', { name: /Problema 1 - Introdução/ });
      expect(screen.queryByRole('button', { name: /relatório final/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /convidar/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /ações de problema/i })).not.toBeInTheDocument();
      expect(roomService.getById).not.toHaveBeenCalled();
    });

    it('shows the access notice when the student is not in the room', async () => {
      vi.mocked(roomService.listMyRooms).mockResolvedValue([]);
      renderComponent(mockStudent);

      expect(await screen.findByRole('alert')).toHaveTextContent('Você não faz parte desta turma.');
    });
  });

  describe('when the room cannot be opened', () => {
    it('keeps only the access notice with a way back to the rooms', async () => {
      vi.mocked(roomService.getById).mockRejectedValue(
        new ApiError(403, ['Acesso negado para o seu perfil de usuário.']),
      );
      renderComponent(mockTeacher);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Acesso negado para o seu perfil de usuário.',
      );
      expect(screen.queryByRole('button', { name: /abrir conversas/i })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Ver minhas turmas' })).toBeInTheDocument();
      expect(screen.queryByPlaceholderText('Pesquisar problema')).not.toBeInTheDocument();
      expect(screen.queryByText(/Nenhum problema disponível/)).not.toBeInTheDocument();
    });
  });
});
