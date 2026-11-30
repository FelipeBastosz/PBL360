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
  MAX_PDF_ATTACHMENT_BYTES as MAX_ATTACHMENT_BYTES,
  normalizePdfFileName,
  PDF_ATTACHMENT_MIME_TYPE as PDF_MIME_TYPE,
} from '@/shared/files/pdf-attachment';
import { AttachmentCategory } from '../enums/attachment-category.enum';
import { InvalidAttachmentError } from '../errors/invalid-attachment.error';
import { Session } from './session.entity';

export { MAX_ATTACHMENT_BYTES, PDF_MIME_TYPE };
export { normalizePdfFileName as normalizeFileName };

const VALID_CATEGORIES = new Set(Object.values(AttachmentCategory));

export interface NewSessionAttachment {
  sessionId: string;
  uploadedBy: string;
  fileName: string | undefined;
  content: Buffer;
  category: AttachmentCategory;
}

function assertValidUpload(input: NewSessionAttachment): void {
  if (input.content.length === 0) throw new InvalidAttachmentError('O arquivo enviado está vazio.');
  if (input.content.length > MAX_ATTACHMENT_BYTES) {
    throw new InvalidAttachmentError('O arquivo deve ter no máximo 10 MB.');
  }
  if (!hasPdfSignature(input.content)) {
    throw new InvalidAttachmentError('Envie um arquivo PDF.');
  }
  if (!VALID_CATEGORIES.has(input.category)) {
    throw new InvalidAttachmentError('Categoria de anexo inválida.');
  }
}

@Entity('session_attachments')
@Index('idx_session_attachments_session', ['sessionId', 'createdAt'])
@Index('idx_session_attachments_session_category', ['sessionId', 'category', 'createdAt'])
@Check('ck_session_attachments_mime_type', `mime_type = 'application/pdf'`)
@Check('ck_session_attachments_size', 'octet_length(content) BETWEEN 1 AND 10485760')
@Check('ck_session_attachments_category', `category IN ('TABLE_REPORT', 'SESSION_ATTACHMENT')`)
export class SessionAttachment {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'pk_session_attachments' })
  id!: string;

  @Column({ name: 'session_id', type: 'uuid' })
  sessionId!: string;

  @Column({ name: 'uploaded_by', type: 'uuid' })
  uploadedBy!: string;

  @Column({ name: 'file_name', type: 'varchar', length: 255 })
  fileName!: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 50 })
  mimeType!: string;

  @Column({ name: 'size_bytes', type: 'integer' })
  sizeBytes!: number;

  @Column({ type: 'varchar', length: 30 })
  category!: AttachmentCategory;

  @Column({ type: 'bytea' })
  content!: Buffer;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => Session, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id', foreignKeyConstraintName: 'fk_session_attachments_session' })
  session?: Session;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'uploaded_by', foreignKeyConstraintName: 'fk_session_attachments_uploader' })
  uploader?: User;

  static fromUpload(input: NewSessionAttachment): SessionAttachment {
    assertValidUpload(input);
    const attachment = new SessionAttachment();
    attachment.sessionId = input.sessionId;
    attachment.uploadedBy = input.uploadedBy;
    attachment.fileName = normalizePdfFileName(input.fileName);
    attachment.mimeType = PDF_MIME_TYPE;
    attachment.sizeBytes = input.content.length;
    attachment.content = input.content;
    attachment.category = input.category;
    return attachment;
  }
}
