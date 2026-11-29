import type { ProblemAttachment } from '../entities/problem-attachment.entity';

export const PROBLEM_ATTACHMENT_REPOSITORY = Symbol('PROBLEM_ATTACHMENT_REPOSITORY');

export interface ProblemAttachmentSummary {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploader: { id: string; name: string };
  createdAt: Date;
}

export interface ProblemAttachmentFile {
  fileName: string;
  mimeType: string;
  content: Buffer;
}

export interface ProblemAttachmentRepository {
  create(attachment: ProblemAttachment): Promise<ProblemAttachmentSummary>;
  listByProblem(problemId: string): Promise<ProblemAttachmentSummary[]>;
  findFile(problemId: string, attachmentId: string): Promise<ProblemAttachmentFile | null>;
  findUploader(problemId: string, attachmentId: string): Promise<string | null>;
  delete(problemId: string, attachmentId: string): Promise<void>;
}
