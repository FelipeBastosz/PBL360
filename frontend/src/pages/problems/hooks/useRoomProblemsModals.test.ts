import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomHeading } from '@/services/memberRoom.service';
import { roomService } from '@/services/room.service';
import type { Room } from '@/types/room';
import { useRoomProblemsModals } from './useRoomProblemsModals';

const mockNotify = vi.fn();

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: mockNotify }),
}));

vi.mock('@/services/room.service', () => ({
  roomService: {
    listTutors: vi.fn(),
  },
}));

const mockRoom: Room = {
  id: 'room-1',
  nome: 'Turma de Teste',
  codigoDisciplina: 'EXA801',
  codigoSala: 'aB7kP2x9',
  semestre: '2026.2',
  ativo: true,
  criadoEm: '2026-01-01T00:00:00.000Z',
  professorResponsavelId: 'owner-1',
};

describe('useRoomProblemsModals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens the transfer modal listing only tutors other than the owner', async () => {
    vi.mocked(roomService.listTutors).mockResolvedValue([
      { id: 'owner-1', nome: 'Prof. Titular', email: 'owner@test.com', responsavel: true },
      { id: 'tutor-2', nome: 'Profa. Santos', email: 'santos@test.com', responsavel: false },
    ]);

    const setRoom = vi.fn();
    const setProblems = vi.fn();
    const { result } = renderHook(() =>
      useRoomProblemsModals('room-1', 'owner-1', setRoom, setProblems),
    );

    await act(async () => {
      await result.current.handleTransferClick();
    });

    expect(result.current.isTransferOpen).toBe(true);
    expect(result.current.eligibleTutors).toEqual([
      { id: 'tutor-2', nome: 'Profa. Santos', email: 'santos@test.com', responsavel: false },
    ]);
  });

  it('transitions to invite sheet on professores tab when startInviteCoTutor is called', () => {
    const setRoom = vi.fn();
    const setProblems = vi.fn();
    const { result } = renderHook(() =>
      useRoomProblemsModals('room-1', 'owner-1', setRoom, setProblems),
    );

    act(() => {
      result.current.startInviteCoTutor();
    });

    expect(result.current.isTransferOpen).toBe(false);
    expect(result.current.isInviteOpen).toBe(true);
    expect(result.current.inviteTab).toBe('professores');
  });

  it('resumes transfer modal after adding a tutor', async () => {
    vi.mocked(roomService.listTutors).mockResolvedValue([
      { id: 'owner-1', nome: 'Prof. Titular', email: 'owner@test.com', responsavel: true },
      { id: 'tutor-3', nome: 'Novo Professor', email: 'novo@test.com', responsavel: false },
    ]);

    const setRoom = vi.fn();
    const setProblems = vi.fn();
    const { result } = renderHook(() =>
      useRoomProblemsModals('room-1', 'owner-1', setRoom, setProblems),
    );

    act(() => {
      result.current.startInviteCoTutor();
    });

    await act(async () => {
      result.current.handleTutorAdded();
    });

    expect(result.current.isInviteOpen).toBe(false);
    expect(result.current.isTransferOpen).toBe(true);
    expect(result.current.eligibleTutors).toHaveLength(1);
  });

  it('updates room state when handleTransferred is called', () => {
    const setProblems = vi.fn();

    const { result } = renderHook(() => {
      const [room, setRoom] = useState<Room | RoomHeading | null>(mockRoom);
      const modals = useRoomProblemsModals('room-1', 'owner-1', setRoom, setProblems);
      return { room, modals };
    });

    act(() => {
      result.current.modals.handleTransferred('tutor-2');
    });

    expect(result.current.room).toEqual({ ...mockRoom, professorResponsavelId: 'tutor-2' });
  });

  it('keeps the transfer modal closed with an error notice when loading tutors fails on open', async () => {
    vi.mocked(roomService.listTutors).mockRejectedValue(new Error('Network error'));

    const setRoom = vi.fn();
    const setProblems = vi.fn();
    const { result } = renderHook(() =>
      useRoomProblemsModals('room-1', 'owner-1', setRoom, setProblems),
    );

    await act(async () => {
      await result.current.handleTransferClick();
    });

    expect(result.current.isTransferOpen).toBe(false);
    expect(mockNotify).toHaveBeenCalledWith({
      tone: 'error',
      message: 'Ocorreu um erro inesperado. Tente novamente.',
    });
  });

  it('keeps the transfer modal closed with an error notice when reloading tutors fails on resume', async () => {
    vi.mocked(roomService.listTutors).mockRejectedValue(new Error('Network error'));

    const setRoom = vi.fn();
    const setProblems = vi.fn();
    const { result } = renderHook(() =>
      useRoomProblemsModals('room-1', 'owner-1', setRoom, setProblems),
    );

    act(() => {
      result.current.startInviteCoTutor();
    });

    await act(async () => {
      result.current.handleTutorAdded();
    });

    expect(result.current.isInviteOpen).toBe(false);
    expect(result.current.isTransferOpen).toBe(false);
    expect(mockNotify).toHaveBeenCalledWith({
      tone: 'error',
      message: 'Ocorreu um erro inesperado. Tente novamente.',
    });
  });
});
