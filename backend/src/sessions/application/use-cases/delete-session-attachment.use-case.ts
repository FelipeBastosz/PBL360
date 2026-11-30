import { Inject, Injectable } from '@nestjs/common';
import type { RoomMember } from '@/rooms/application/services/room-access.service';
import { ForbiddenError, NotFoundError } from '@/shared/errors/application.error';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { AttachmentCategory } from '../../domain/enums/attachment-category.enum';
import { SessionRole } from '../../domain/enums/session-role.enum';
import {
  SESSION_ATTACHMENT_REPOSITORY,
  type SessionAttachmentRepository,
} from '../../domain/repositories/session-attachment.repository';
import {
  SESSION_ROLE_REPOSITORY,
  type SessionRoleRepository,
} from '../../domain/repositories/session-role.repository';
import { SessionAccessService } from '../services/session-access.service';

export interface DeleteSessionAttachmentInput {
  sessionId: string;
  attachmentId: string;
  member: RoomMember;
}

@Injectable()
export class DeleteSessionAttachmentUseCase {
  constructor(
    private readonly access: SessionAccessService,
    @Inject(SESSION_ATTACHMENT_REPOSITORY)
    private readonly attachments: SessionAttachmentRepository,
    @Inject(SESSION_ROLE_REPOSITORY)
    private readonly roles: SessionRoleRepository,
  ) {}

  async execute({ sessionId, attachmentId, member }: DeleteSessionAttachmentInput): Promise<void> {
    await this.access.assertMemberCanAccessSession(sessionId, member);
    const attachment = await this.attachments.findDetails(sessionId, attachmentId);
    if (!attachment) throw new NotFoundError('Anexo não encontrado.');
    await this.assertCanDelete(member, sessionId, attachment);
    await this.attachments.delete(attachmentId);
  }

  private async assertCanDelete(
    member: RoomMember,
    sessionId: string,
    attachment: { uploadedBy: string; category: AttachmentCategory },
  ): Promise<void> {
    if (attachment.category === AttachmentCategory.TABLE_REPORT) {
      await this.assertTableSecretary(member, sessionId);
      return;
    }
    if (member.type !== UserType.TUTOR && attachment.uploadedBy !== member.id) {
      throw new ForbiddenError('Você só pode excluir os anexos que você enviou.');
    }
  }

  private async assertTableSecretary(member: RoomMember, sessionId: string): Promise<void> {
    const assignments = await this.roles.list(sessionId);
    const isSecretary = assignments.some(
      (assignment) =>
        assignment.studentId === member.id && assignment.role === SessionRole.TABLE_SECRETARY,
    );
    if (!isSecretary) {
      throw new ForbiddenError('Somente o secretário da mesa pode remover o relatório da mesa.');
    }
  }
}
