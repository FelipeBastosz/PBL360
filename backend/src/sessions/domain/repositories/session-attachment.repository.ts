import type { AttachmentCategory } from '../enums/attachment-category.enum';
import type { SessionAttachment } from '../entities/session-attachment.entity';

export const SESSION_ATTACHMENT_REPOSITORY = Symbol('SESSION_ATTACHMENT_REPOSITORY');

export interface SessionAttachmentSummary {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: AttachmentCategory;
  uploader: { id: string; name: string };
  createdAt: Date;
}

export interface ProblemTableReportSession {
  id: string;
  title: string;
  date: string;
  orderIndex: number;
}

export interface ProblemTableReportSummary extends SessionAttachmentSummary {
  session: ProblemTableReportSession;
}

export interface SessionAttachmentFile {
  fileName: string;
  mimeType: string;
  content: Buffer;
}

export interface SessionAttachmentDetails {
  uploadedBy: string;
  category: AttachmentCategory;
}

export interface SessionAttachmentRepository {
  create(attachment: SessionAttachment): Promise<SessionAttachmentSummary>;
  listBySession(sessionId: string): Promise<SessionAttachmentSummary[]>;
  listTableReportsByProblem(
    roomId: string,
    problemId: string,
  ): Promise<ProblemTableReportSummary[]>;
  findFile(sessionId: string, attachmentId: string): Promise<SessionAttachmentFile | null>;
  findDetails(sessionId: string, attachmentId: string): Promise<SessionAttachmentDetails | null>;
  delete(attachmentId: string): Promise<void>;
}
