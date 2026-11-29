import { Inject, Injectable } from '@nestjs/common';
import type { RoomMember } from '@/rooms/application/services/room-access.service';
import { ForbiddenError, NotFoundError } from '@/shared/errors/application.error';
import { UserType } from '@/users/domain/enums/user-type.enum';
import {
  PROBLEM_ATTACHMENT_REPOSITORY,
  type ProblemAttachmentRepository,
} from '../../domain/repositories/problem-attachment.repository';
import { ProblemAttachmentAccessService } from '../services/problem-attachment-access.service';

export interface DeleteProblemAttachmentInput {
  roomId: string;
  problemId: string;
  attachmentId: string;
  member: RoomMember;
}

@Injectable()
export class DeleteProblemAttachmentUseCase {
  constructor(
    private readonly access: ProblemAttachmentAccessService,
    @Inject(PROBLEM_ATTACHMENT_REPOSITORY)
    private readonly attachments: ProblemAttachmentRepository,
  ) {}

  async execute(input: DeleteProblemAttachmentInput): Promise<void> {
    await this.access.assertMemberCanAccessProblem(input.roomId, input.problemId, input.member);
    const uploaderId = await this.attachments.findUploader(input.problemId, input.attachmentId);
    if (!uploaderId) throw new NotFoundError('Anexo não encontrado.');
    this.assertCanDelete(input.member, uploaderId);
    await this.attachments.delete(input.problemId, input.attachmentId);
  }

  private assertCanDelete(member: RoomMember, uploaderId: string): void {
    if (member.type !== UserType.TUTOR && uploaderId !== member.id) {
      throw new ForbiddenError('Você só pode excluir os anexos que você enviou.');
    }
  }
}
