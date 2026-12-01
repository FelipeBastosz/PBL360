import type { RoomAccessService } from '@/rooms/application/services/room-access.service';
import { NotFoundError } from '@/shared/errors/application.error';
import { stub } from '@/shared/testing/stub';
import { UserType } from '@/users/domain/enums/user-type.enum';
import type { Problem } from '../../domain/entities/problem.entity';
import type { ProblemRepository } from '../../domain/repositories/problem.repository';
import { ProblemAttachmentAccessService } from './problem-attachment-access.service';

describe('ProblemAttachmentAccessService', () => {
  const member = { id: 'user-1', type: UserType.TUTOR };
  let problems: jest.Mocked<Pick<ProblemRepository, 'findById'>>;
  let roomAccess: jest.Mocked<Pick<RoomAccessService, 'assertMemberCanAccessRoom'>>;
  let service: ProblemAttachmentAccessService;

  beforeEach(() => {
    problems = { findById: jest.fn() };
    roomAccess = { assertMemberCanAccessRoom: jest.fn().mockResolvedValue(undefined) };
    service = new ProblemAttachmentAccessService(
      stub<ProblemRepository>(problems),
      stub<RoomAccessService>(roomAccess),
    );
  });

  it('allows a member of the room to access a problem that belongs to it', async () => {
    problems.findById.mockResolvedValue(stub<Problem>({ id: 'problem-1', roomId: 'room-1' }));

    await expect(
      service.assertMemberCanAccessProblem('room-1', 'problem-1', member),
    ).resolves.toBeUndefined();
    expect(roomAccess.assertMemberCanAccessRoom).toHaveBeenCalledWith('room-1', member);
  });

  it('rejects a problem that does not exist', async () => {
    problems.findById.mockResolvedValue(null);

    await expect(
      service.assertMemberCanAccessProblem('room-1', 'problem-1', member),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects a problem that belongs to another room', async () => {
    problems.findById.mockResolvedValue(stub<Problem>({ id: 'problem-1', roomId: 'room-2' }));

    await expect(
      service.assertMemberCanAccessProblem('room-1', 'problem-1', member),
    ).rejects.toThrow('Problema não encontrado.');
  });

  it('does not look the problem up when the member cannot access the room', async () => {
    roomAccess.assertMemberCanAccessRoom.mockRejectedValue(new Error('forbidden'));

    await expect(
      service.assertMemberCanAccessProblem('room-1', 'problem-1', member),
    ).rejects.toThrow('forbidden');
    expect(problems.findById).not.toHaveBeenCalled();
  });
});
