import { Inject, Injectable } from '@nestjs/common';
import type { RoomMember } from '@/rooms/application/services/room-access.service';
import { ForbiddenError, InvalidRequestError } from '@/shared/errors/application.error';
import { SessionAttachment } from '../../domain/entities/session-attachment.entity';
import { AttachmentCategory } from '../../domain/enums/attachment-category.enum';
import {
  SESSION_ATTACHMENT_REPOSITORY,
  type SessionAttachmentRepository,
  type SessionAttachmentSummary,
} from '../../domain/repositories/session-attachment.repository';
import {
  SESSION_ROLE_REPOSITORY,
  type SessionRoleRepository,
} from '../../domain/repositories/session-role.repository';
import { SessionRole } from '../../domain/enums/session-role.enum';
import { SessionAccessService } from '../services/session-access.service';

export interface UploadSessionAttachmentInput {
  sessionId: string;
  member: RoomMember;
  fileName: string | undefined;
  content: Buffer | undefined;
  category: AttachmentCategory | undefined;
}

@Injectable()
export class UploadSessionAttachmentUseCase {
  constructor(
    private readonly access: SessionAccessService,
    @Inject(SESSION_ATTACHMENT_REPOSITORY)
    private readonly attachments: SessionAttachmentRepository,
    @Inject(SESSION_ROLE_REPOSITORY)
    private readonly roles: SessionRoleRepository,
  ) {}

  async execute(input: UploadSessionAttachmentInput): Promise<SessionAttachmentSummary> {
    await this.access.assertMemberCanAccessSession(input.sessionId, input.member);
    await this.assertCanUploadTableReport(input);
    if (!input.category) {
      throw new InvalidRequestError('A categoria deve ser "RELATORIO_MESA" ou "ANEXO_SESSAO".');
    }
    if (!input.content) throw new InvalidRequestError('Envie um arquivo PDF no campo "arquivo".');
    const attachment = SessionAttachment.fromUpload({
      sessionId: input.sessionId,
      uploadedBy: input.member.id,
      fileName: input.fileName,
      content: input.content,
      category: input.category,
    });
    return this.attachments.create(attachment);
  }

  private async assertCanUploadTableReport(input: UploadSessionAttachmentInput): Promise<void> {
    if (input.category !== AttachmentCategory.TABLE_REPORT) return;
    const assignments = await this.roles.list(input.sessionId);
    const isSecretary = assignments.some(
      (assignment) =>
        assignment.studentId === input.member.id && assignment.role === SessionRole.TABLE_SECRETARY,
    );
    if (!isSecretary) {
      throw new ForbiddenError('Somente o secretário da mesa pode adicionar o relatório da mesa.');
    }
  }
}
