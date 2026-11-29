import { Inject, Injectable } from '@nestjs/common';
import type { RoomMember } from '@/rooms/application/services/room-access.service';
import { InvalidRequestError } from '@/shared/errors/application.error';
import { ProblemAttachment } from '../../domain/entities/problem-attachment.entity';
import {
  PROBLEM_ATTACHMENT_REPOSITORY,
  type ProblemAttachmentRepository,
  type ProblemAttachmentSummary,
} from '../../domain/repositories/problem-attachment.repository';
import { ProblemAttachmentAccessService } from '../services/problem-attachment-access.service';

export interface UploadProblemAttachmentInput {
  roomId: string;
  problemId: string;
  member: RoomMember;
  fileName: string | undefined;
  content: Buffer | undefined;
}

@Injectable()
export class UploadProblemAttachmentUseCase {
  constructor(
    private readonly access: ProblemAttachmentAccessService,
    @Inject(PROBLEM_ATTACHMENT_REPOSITORY)
    private readonly attachments: ProblemAttachmentRepository,
  ) {}

  async execute(input: UploadProblemAttachmentInput): Promise<ProblemAttachmentSummary> {
    await this.access.assertMemberCanAccessProblem(input.roomId, input.problemId, input.member);
    if (!input.content) throw new InvalidRequestError('Envie um arquivo PDF no campo "arquivo".');
    const attachment = ProblemAttachment.fromUpload({
      problemId: input.problemId,
      uploadedBy: input.member.id,
      fileName: input.fileName,
      content: input.content,
    });
    return this.attachments.create(attachment);
  }
}
