import { Inject, Injectable } from '@nestjs/common';
import type { RoomMember } from '@/rooms/application/services/room-access.service';
import { NotFoundError } from '@/shared/errors/application.error';
import {
  PROBLEM_ATTACHMENT_REPOSITORY,
  type ProblemAttachmentFile,
  type ProblemAttachmentRepository,
} from '../../domain/repositories/problem-attachment.repository';
import { ProblemAttachmentAccessService } from '../services/problem-attachment-access.service';

export interface DownloadProblemAttachmentInput {
  roomId: string;
  problemId: string;
  attachmentId: string;
  member: RoomMember;
}

@Injectable()
export class DownloadProblemAttachmentUseCase {
  constructor(
    private readonly access: ProblemAttachmentAccessService,
    @Inject(PROBLEM_ATTACHMENT_REPOSITORY)
    private readonly attachments: ProblemAttachmentRepository,
  ) {}

  async execute(input: DownloadProblemAttachmentInput): Promise<ProblemAttachmentFile> {
    await this.access.assertMemberCanAccessProblem(input.roomId, input.problemId, input.member);
    const file = await this.attachments.findFile(input.problemId, input.attachmentId);
    if (!file) throw new NotFoundError('Anexo não encontrado.');
    return file;
  }
}
