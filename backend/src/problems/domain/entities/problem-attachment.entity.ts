import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '@/users/domain/entities/user.entity';
import {
  hasPdfSignature,
  MAX_PDF_ATTACHMENT_BYTES,
  normalizePdfFileName,
  PDF_ATTACHMENT_MIME_TYPE,
} from '@/shared/files/pdf-attachment';
import { InvalidProblemAttachmentError } from '../errors/invalid-problem-attachment.error';
import { Problem } from './problem.entity';

export const MAX_PROBLEM_ATTACHMENT_BYTES = MAX_PDF_ATTACHMENT_BYTES;
export const PROBLEM_ATTACHMENT_MIME_TYPE = PDF_ATTACHMENT_MIME_TYPE;

export interface NewProblemAttachment {
  problemId: string;
  uploadedBy: string;
  fileName: string | undefined;
  content: Buffer;
}

function assertValidUpload(content: Buffer): void {
  if (content.length === 0) {
    throw new InvalidProblemAttachmentError('O arquivo enviado está vazio.');
  }
  if (content.length > MAX_PROBLEM_ATTACHMENT_BYTES) {
    throw new InvalidProblemAttachmentError('O arquivo deve ter no máximo 10 MB.');
  }
  if (!hasPdfSignature(content)) {
    throw new InvalidProblemAttachmentError('Envie um arquivo PDF.');
  }
}

@Entity('problem_attachments')
@Index('idx_problem_attachments_problem', ['problemId', 'createdAt'])
@Check('ck_problem_attachments_mime_type', `mime_type = 'application/pdf'`)
@Check('ck_problem_attachments_size', 'octet_length(content) BETWEEN 1 AND 10485760')
export class ProblemAttachment {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'pk_problem_attachments' })
  id!: string;

  @Column({ name: 'problem_id', type: 'uuid' })
  problemId!: string;

  @Column({ name: 'uploaded_by', type: 'uuid' })
  uploadedBy!: string;

  @Column({ name: 'file_name', type: 'varchar', length: 255 })
  fileName!: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 50 })
  mimeType!: string;

  @Column({ name: 'size_bytes', type: 'integer' })
  sizeBytes!: number;

  @Column({ type: 'bytea' })
  content!: Buffer;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => Problem, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'problem_id', foreignKeyConstraintName: 'fk_problem_attachments_problem' })
  problem?: Problem;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'uploaded_by', foreignKeyConstraintName: 'fk_problem_attachments_uploader' })
  uploader?: User;

  static fromUpload(input: NewProblemAttachment): ProblemAttachment {
    assertValidUpload(input.content);
    const attachment = new ProblemAttachment();
    attachment.problemId = input.problemId;
    attachment.uploadedBy = input.uploadedBy;
    attachment.fileName = normalizePdfFileName(input.fileName);
    attachment.mimeType = PROBLEM_ATTACHMENT_MIME_TYPE;
    attachment.sizeBytes = input.content.length;
    attachment.content = input.content;
    return attachment;
  }
}
