import { Inject, Injectable } from '@nestjs/common';
import type { RoomMember } from '@/rooms/application/services/room-access.service';
import {
  PROBLEM_ATTACHMENT_REPOSITORY,
  type ProblemAttachmentRepository,
  type ProblemAttachmentSummary,
} from '../../domain/repositories/problem-attachment.repository';
import { ProblemAttachmentAccessService } from '../services/problem-attachment-access.service';

export interface ListProblemAttachmentsInput {
  roomId: string;
  problemId: string;
  member: RoomMember;
}

@Injectable()
export class ListProblemAttachmentsUseCase {
  constructor(
    private readonly access: ProblemAttachmentAccessService,
    @Inject(PROBLEM_ATTACHMENT_REPOSITORY)
    private readonly attachments: ProblemAttachmentRepository,
  ) {}

  async execute(input: ListProblemAttachmentsInput): Promise<ProblemAttachmentSummary[]> {
    await this.access.assertMemberCanAccessProblem(input.roomId, input.problemId, input.member);
    return this.attachments.listByProblem(input.problemId);
  }
}
