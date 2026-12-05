import { QueryFailedError, type Repository } from 'typeorm';
import { Room } from '../../domain/entities/room.entity';
import {
  hasRoomStudent,
  hasRoomTutor,
  listRoomTutors,
  removeRoomStudent,
} from './room-member-queries';
import { listRoomStudents, queryStudentRooms } from './room-student-queries';
import { executeTransferRoomOwnership } from './room-ownership-queries';
import { fetchTutorSummary } from './room-row';
import { PgRoomRepository } from './pg-room.repository';

jest.mock('./room-member-queries', () => ({
  hasRoomStudent: jest.fn(),
  hasRoomTutor: jest.fn(),
  listRoomTutors: jest.fn(),
  removeRoomStudent: jest.fn(),
}));
jest.mock('./room-student-queries', () => ({
  listRoomStudents: jest.fn(),
  queryStudentRooms: jest.fn(),
}));
jest.mock('./room-ownership-queries', () => ({ executeTransferRoomOwnership: jest.fn() }));
jest.mock('./room-row', () => ({
  ROOM_COLUMNS: 'room columns',
  ROOM_WITH_TUTOR_COLUMNS: 'room columns with tutor',
  toRoomEntity: (_repository: unknown, row: unknown) => row,
  fetchTutorSummary: jest.fn(),
}));

interface RoomsDouble {
  query?: jest.Mock;
  create?: jest.Mock;
  manager?: { transaction: jest.Mock };
}

const repositoryWith = (double: RoomsDouble) =>
  new PgRoomRepository(double as unknown as Repository<Room>);

const queryRepository = (query: jest.Mock) =>
  repositoryWith({ query, create: jest.fn((value: unknown) => value) });

const transactionalRepository = (manager: { query: jest.Mock }) =>
  repositoryWith({
    manager: {
      transaction: jest.fn((work: (tx: typeof manager) => unknown) => work(manager)),
    },
    create: jest.fn((row: unknown) => row),
    query: jest.fn(),
  });

describe('PgRoomRepository', () => {
  const room = Object.assign(new Room(), {
    id: 'room-1',
    tutorId: 'tutor-1',
    name: 'Turma',
    courseCode: 'EXA',
    roomCode: 'ABC123',
    semester: '2026.1',
    active: true,
    createdAt: new Date(),
    deletedAt: null,
  });
  beforeEach(() => jest.clearAllMocks());

  describe('create', () => {
    const creationManager = () => ({
      query: jest
        .fn()
        .mockResolvedValueOnce([room])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ name: 'Docente', email: 'teacher@example.com' }]),
    });

    it('returns the inserted room', async () => {
      const repository = transactionalRepository(creationManager());

      await expect(repository.create(room)).resolves.toMatchObject({ id: 'room-1' });
    });

    it('links the creator as tutor of the new room', async () => {
      const manager = creationManager();
      await transactionalRepository(manager).create(room);

      expect(manager.query.mock.calls[1]).toEqual([
        expect.stringContaining('INSERT INTO room_tutors'),
        ['room-1', 'tutor-1'],
      ]);
    });

    it('fetches the tutor summary inside the transaction', async () => {
      const manager = creationManager();
      await transactionalRepository(manager).create(room);

      expect(jest.mocked(fetchTutorSummary).mock.calls).toEqual([[manager, 'tutor-1']]);
    });

    it('maps a duplicated room code to a room code conflict', async () => {
      const duplicate = new QueryFailedError('insert', [], {
        code: '23505',
        constraint: 'uq_rooms_room_code',
      });
      const repository = repositoryWith({
        manager: { transaction: jest.fn().mockRejectedValue(duplicate) },
      });

      await expect(repository.create(room)).rejects.toThrow('ABC123');
    });
  });

  describe('queries', () => {
    it('finds a room by id', async () => {
      const repository = queryRepository(jest.fn().mockResolvedValueOnce([room]));

      await expect(repository.findById('room-1')).resolves.toMatchObject({ id: 'room-1' });
    });

    it('returns null for an unknown room code', async () => {
      const repository = queryRepository(jest.fn().mockResolvedValueOnce([]));

      await expect(repository.findByRoomCode('missing')).resolves.toBeNull();
    });

    it('joins a student to the room', async () => {
      const query = jest.fn().mockResolvedValueOnce([]);

      await expect(
        queryRepository(query).joinStudent('room-1', 'student-1'),
      ).resolves.toBeUndefined();
      expect((query.mock.calls[0] as unknown[])[1]).toEqual(['room-1', 'student-1']);
    });

    it('lists the tutor rooms with their totals', async () => {
      const repository = queryRepository(
        jest.fn().mockResolvedValueOnce([{ ...room, totalStudents: 4, totalProblems: 2 }]),
      );

      await expect(repository.findByTutorId('tutor-1')).resolves.toMatchObject([
        { room: { id: 'room-1' }, totalStudents: 4, totalProblems: 2 },
      ]);
    });
  });

  describe('update', () => {
    beforeEach(() => {
      jest
        .mocked(fetchTutorSummary)
        .mockResolvedValue({ name: 'Docente', email: 'teacher@example.com' });
    });

    it('returns the updated room with the tutor name', async () => {
      const repository = queryRepository(jest.fn().mockResolvedValueOnce([[room], 1]));

      await expect(repository.update(room)).resolves.toMatchObject({
        id: 'room-1',
        tutorName: 'Docente',
      });
    });

    it('looks up the tutor of the updated room', async () => {
      await queryRepository(jest.fn().mockResolvedValueOnce([[room], 1])).update(room);

      expect(jest.mocked(fetchTutorSummary).mock.calls).toEqual([[expect.anything(), 'tutor-1']]);
    });

    it('soft-deletes the room with its deletion date', async () => {
      const query = jest.fn().mockResolvedValueOnce([]);
      const deletedAt = new Date();

      await queryRepository(query).softDelete(Object.assign(new Room(), room, { deletedAt }));

      expect((query.mock.calls[0] as unknown[])[1]).toEqual(['room-1', deletedAt]);
    });
  });

  describe('membership', () => {
    it('reports a tutor added when a row is inserted', async () => {
      const repository = queryRepository(jest.fn().mockResolvedValueOnce([{ room_id: 'room-1' }]));

      await expect(repository.addTutor('room-1', 'tutor-2')).resolves.toBe(true);
    });

    it('reports no tutor removed when nothing is deleted', async () => {
      const repository = queryRepository(jest.fn().mockResolvedValueOnce([[], 0]));

      await expect(repository.removeTutor('room-1', 'tutor-2')).resolves.toBe(false);
    });

    it('delegates the tutor membership check', async () => {
      jest.mocked(hasRoomTutor).mockResolvedValue(true);

      await expect(queryRepository(jest.fn()).hasTutor('room-1', 'tutor-2')).resolves.toBe(true);
    });

    it('delegates the student membership check', async () => {
      jest.mocked(hasRoomStudent).mockResolvedValue(false);

      await expect(queryRepository(jest.fn()).hasStudent('room-1', 'student-1')).resolves.toBe(
        false,
      );
    });

    it('delegates the tutor listing', async () => {
      jest.mocked(listRoomTutors).mockResolvedValue([]);

      await expect(queryRepository(jest.fn()).listTutors('room-1')).resolves.toEqual([]);
    });

    it('delegates the student removal', async () => {
      jest.mocked(removeRoomStudent).mockResolvedValue(true);

      await expect(queryRepository(jest.fn()).removeStudent('room-1', 'student-1')).resolves.toBe(
        true,
      );
    });

    it('delegates the student room listing', async () => {
      jest.mocked(queryStudentRooms).mockResolvedValue([]);

      await expect(queryRepository(jest.fn()).findForStudent('student-1')).resolves.toEqual([]);
    });

    it('delegates the room student listing', async () => {
      jest.mocked(listRoomStudents).mockResolvedValue([]);

      await expect(queryRepository(jest.fn()).findStudents('room-1')).resolves.toEqual([]);
    });
  });

  it('transfers ownership in a transaction', async () => {
    const manager = { query: jest.fn() };
    const repository = transactionalRepository(manager);
    const input = {
      roomId: 'room-1',
      expectedOwnerId: 'tutor-1',
      newOwnerId: 'tutor-2',
      transferredById: 'tutor-1',
    };
    jest
      .mocked(executeTransferRoomOwnership)
      .mockResolvedValue({ status: 'transferred', roomId: 'room-1', ownerId: 'tutor-2' });

    await expect(repository.transferOwnership(input)).resolves.toEqual({
      status: 'transferred',
      roomId: 'room-1',
      ownerId: 'tutor-2',
    });
    expect(executeTransferRoomOwnership).toHaveBeenCalledWith(manager, input);
  });
});
