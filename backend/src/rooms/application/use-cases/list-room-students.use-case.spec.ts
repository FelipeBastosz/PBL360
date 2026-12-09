import { ForbiddenError } from '@/shared/errors/application.error';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { RoomAccessService } from '../services/room-access.service';
import { roomRepositoryStub } from '../../testing/room-fixtures';
import { ListRoomStudentsUseCase } from './list-room-students.use-case';

describe('ListRoomStudentsUseCase', () => {
  const rooms = roomRepositoryStub();
  const roomAccess = { assertMemberCanAccessRoom: jest.fn() };
  let useCase: ListRoomStudentsUseCase;

  beforeEach(() => {
    jest.resetAllMocks();
    useCase = new ListRoomStudentsUseCase(rooms, roomAccess as unknown as RoomAccessService);
  });

  it('returns full student profile data for a tutor', async () => {
    const member = { id: 'tutor-1', type: UserType.TUTOR };
    const expected = [
      {
        id: 'student-1',
        name: 'Ana',
        email: '20260001@discente.uefs.br',
        registrationNumber: '20260001',
        joinedAt: new Date('2026-10-01T12:00:00.000Z'),
      },
    ];
    rooms.findStudents.mockResolvedValue(expected);

    await expect(useCase.execute('room-1', member)).resolves.toEqual(expected);
    expect(roomAccess.assertMemberCanAccessRoom).toHaveBeenCalledWith('room-1', member);
  });

  it('omits email and registrationNumber when requested by a student', async () => {
    const member = { id: 'student-1', type: UserType.STUDENT };
    const joinedAt = new Date('2026-10-01T12:00:00.000Z');
    rooms.findStudents.mockResolvedValue([
      {
        id: 'student-1',
        name: 'Ana',
        email: '20260001@discente.uefs.br',
        registrationNumber: '20260001',
        joinedAt,
      },
    ]);

    const result = await useCase.execute('room-1', member);

    expect(result).toEqual([{ id: 'student-1', name: 'Ana', joinedAt }]);
    expect(result[0]).not.toHaveProperty('email');
    expect(result[0]).not.toHaveProperty('registrationNumber');
    expect(roomAccess.assertMemberCanAccessRoom).toHaveBeenCalledWith('room-1', member);
  });

  it('does not list students when member access is denied', async () => {
    const error = new ForbiddenError('negado');
    roomAccess.assertMemberCanAccessRoom.mockRejectedValue(error);

    await expect(
      useCase.execute('room-1', { id: 'outsider', type: UserType.STUDENT }),
    ).rejects.toBe(error);
    expect(rooms.findStudents).not.toHaveBeenCalled();
  });
});
