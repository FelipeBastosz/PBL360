import { UserType } from '@/users/domain/enums/user-type.enum';
import type { CreateRoomUseCase } from '../../application/use-cases/create-room.use-case';
import type { DeleteRoomUseCase } from '../../application/use-cases/delete-room.use-case';
import type { GetRoomDetailUseCase } from '../../application/use-cases/get-room-detail.use-case';
import type { JoinRoomUseCase } from '../../application/use-cases/join-room.use-case';
import type { LeaveRoomUseCase } from '../../application/use-cases/leave-room.use-case';
import type { ListRoomStudentsUseCase } from '../../application/use-cases/list-room-students.use-case';
import type { ListRoomsUseCase } from '../../application/use-cases/list-rooms.use-case';
import type { ListStudentRoomsUseCase } from '../../application/use-cases/list-student-rooms.use-case';
import type { UpdateRoomUseCase } from '../../application/use-cases/update-room.use-case';
import { RoomsController } from './rooms.controller';

const createController = () => {
  const createdAt = new Date('2025-01-01');
  const room = {
    id: 'r1',
    tutorId: 't1',
    tutor: { id: 't1', name: 'Tutor', email: 't@example.test' },
    name: 'Turma',
    courseCode: 'EXA',
    roomCode: 'ABC12345',
    semester: '2025.1',
    active: true,
    createdAt,
  };
  const createRoom = { execute: jest.fn().mockResolvedValue(room) };
  const updateRoom = { execute: jest.fn().mockResolvedValue(room) };
  const deleteRoom = { execute: jest.fn().mockResolvedValue(undefined) };
  const listRooms = {
    execute: jest.fn().mockResolvedValue([{ room, totalStudents: 2, totalProblems: 3 }]),
  };
  const getRoom = { execute: jest.fn().mockResolvedValue(room) };
  const listStudentRooms = {
    execute: jest.fn().mockResolvedValue([
      {
        roomId: 'r1',
        name: 'Turma',
        semester: '2025.1',
        totalStudents: 2,
        totalProblems: 3,
        tutor: null,
      },
    ]),
  };
  const listRoomStudents = {
    execute: jest.fn().mockResolvedValue([
      {
        id: 's1',
        name: 'Aluno',
        email: 's@example.test',
        registrationNumber: '123',
        joinedAt: createdAt,
      },
    ]),
  };
  const joinRoom = { execute: jest.fn().mockResolvedValue(undefined) };
  const leaveRoom = { execute: jest.fn().mockResolvedValue(undefined) };
  const controller = new RoomsController(
    createRoom as jest.Mocked<CreateRoomUseCase>,
    updateRoom as jest.Mocked<UpdateRoomUseCase>,
    deleteRoom as jest.Mocked<DeleteRoomUseCase>,
    listRooms as jest.Mocked<ListRoomsUseCase>,
    getRoom as jest.Mocked<GetRoomDetailUseCase>,
    listStudentRooms as jest.Mocked<ListStudentRoomsUseCase>,
    listRoomStudents as jest.Mocked<ListRoomStudentsUseCase>,
    joinRoom as jest.Mocked<JoinRoomUseCase>,
    leaveRoom as jest.Mocked<LeaveRoomUseCase>,
  );

  return {
    controller,
    createRoom,
    updateRoom,
    deleteRoom,
    listRooms,
    getRoom,
    listStudentRooms,
    listRoomStudents,
    joinRoom,
    leaveRoom,
    room,
    createdAt,
  };
};

describe('RoomsController', () => {
  it('joins a room using its code', async () => {
    const { controller, joinRoom } = createController();

    await expect(controller.joinByCode({ codigoSala: 'ABC12345' }, 's1')).resolves.toEqual({
      mensagem: 'Entrada na sala realizada com sucesso.',
    });
    expect(joinRoom.execute).toHaveBeenCalledWith({ roomCode: 'ABC12345', studentId: 's1' });
  });

  it('extracts the room code from an invite link before joining', async () => {
    const { controller, joinRoom } = createController();

    await expect(
      controller.joinByLink({ link: 'https://pbl360.example.test/salas/ABC12345' }, 's1'),
    ).resolves.toEqual({ mensagem: 'Entrada na sala realizada com sucesso.' });
    expect(joinRoom.execute).toHaveBeenCalledWith({ roomCode: 'ABC12345', studentId: 's1' });
  });

  it('rejects malformed invite links', () => {
    const { controller } = createController();

    expect(() =>
      controller.joinByLink({ link: 'https://pbl360.example.test/invalid' }, 's1'),
    ).toThrow('O link de ingresso é inválido.');
  });

  it('lists rooms available to a student', async () => {
    const { controller, listStudentRooms } = createController();

    await expect(controller.listStudentRooms('s1')).resolves.toMatchObject([
      { salaId: 'r1', totalAlunos: 2, totalProblemas: 3 },
    ]);
    expect(listStudentRooms.execute).toHaveBeenCalledWith('s1');
  });

  it('lists students in a room for its tutor', async () => {
    const { controller, listRoomStudents, createdAt } = createController();

    await expect(
      controller.listRoomStudents('r1', { id: 't1', type: UserType.TUTOR }),
    ).resolves.toEqual([
      {
        id: 's1',
        nome: 'Aluno',
        email: 's@example.test',
        matricula: '123',
        dataEntrada: createdAt,
      },
    ]);
    expect(listRoomStudents.execute).toHaveBeenCalledWith('r1', {
      id: 't1',
      type: UserType.TUTOR,
    });
  });

  it('omits email and matricula in response when the use case hides them for a student', async () => {
    const { controller, listRoomStudents, createdAt } = createController();
    listRoomStudents.execute.mockResolvedValueOnce([
      {
        id: 's1',
        name: 'Aluno',
        joinedAt: createdAt,
      },
    ]);

    const result = await controller.listRoomStudents('r1', { id: 's2', type: UserType.STUDENT });

    expect(result).toEqual([
      {
        id: 's1',
        nome: 'Aluno',
        dataEntrada: createdAt,
      },
    ]);
    expect(result[0]).not.toHaveProperty('email');
    expect(result[0]).not.toHaveProperty('matricula');
  });

  it('lists rooms owned by a tutor', async () => {
    const { controller, listRooms } = createController();

    await expect(controller.list('t1')).resolves.toMatchObject([
      { id: 'r1', nome: 'Turma', totalAlunos: 2 },
    ]);
    expect(listRooms.execute).toHaveBeenCalledWith('t1');
  });

  it('gets room details', async () => {
    const { controller, getRoom } = createController();

    await expect(controller.getDetail('r1', 't1')).resolves.toMatchObject({
      id: 'r1',
      professorResponsavel: { id: 't1' },
    });
    expect(getRoom.execute).toHaveBeenCalledWith({ roomId: 'r1', tutorId: 't1' });
  });

  it('creates a room from the request body', async () => {
    const { controller, createRoom } = createController();

    await expect(
      controller.create({ nome: 'Turma', codigoDisciplina: 'EXA', semestre: '2025.1' }, 't1'),
    ).resolves.toMatchObject({ id: 'r1', codigoSala: 'ABC12345' });
    expect(createRoom.execute).toHaveBeenCalledWith({
      tutorId: 't1',
      name: 'Turma',
      courseCode: 'EXA',
      semester: '2025.1',
    });
  });

  it('updates a room using its route id and tutor id', async () => {
    const { controller, updateRoom } = createController();

    await expect(
      controller.edit('r1', { nome: 'Nova turma', ativo: false }, 't1'),
    ).resolves.toMatchObject({ id: 'r1' });
    expect(updateRoom.execute).toHaveBeenCalledWith({
      roomId: 'r1',
      tutorId: 't1',
      changes: { name: 'Nova turma', semester: undefined, active: false },
    });
  });

  it('deletes a room for its tutor', async () => {
    const { controller, deleteRoom } = createController();

    await expect(controller.delete('r1', 't1')).resolves.toBeUndefined();
    expect(deleteRoom.execute).toHaveBeenCalledWith({ roomId: 'r1', tutorId: 't1' });
  });

  it('allows a student to leave a room', async () => {
    const { controller, leaveRoom } = createController();

    await expect(controller.leaveRoom('r1', 's1')).resolves.toBeUndefined();
    expect(leaveRoom.execute).toHaveBeenCalledWith({ roomId: 'r1', userId: 's1' });
  });
});
