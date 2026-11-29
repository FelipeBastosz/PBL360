import { Inject, Injectable } from '@nestjs/common';
import {
  RoomAccessService,
  type RoomMember,
} from '@/rooms/application/services/room-access.service';
import { NotFoundError } from '@/shared/errors/application.error';
import {
  PROBLEM_REPOSITORY,
  type ProblemRepository,
} from '../../domain/repositories/problem.repository';

@Injectable()
export class ProblemAttachmentAccessService {
  constructor(
    @Inject(PROBLEM_REPOSITORY) private readonly problems: ProblemRepository,
    private readonly roomAccess: RoomAccessService,
  ) {}

  async assertMemberCanAccessProblem(
    roomId: string,
    problemId: string,
    member: RoomMember,
  ): Promise<void> {
    await this.roomAccess.assertMemberCanAccessRoom(roomId, member);
    const problem = await this.problems.findById(problemId);
    if (!problem || problem.roomId !== roomId) {
      throw new NotFoundError('Problema não encontrado.');
    }
  }
}
