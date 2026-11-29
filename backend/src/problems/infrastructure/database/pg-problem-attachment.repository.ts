import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { firstRowOrNull, requireFirstRow } from '@/shared/database/rows';
import { ProblemAttachment } from '../../domain/entities/problem-attachment.entity';
import type {
  ProblemAttachmentFile,
  ProblemAttachmentRepository,
  ProblemAttachmentSummary,
} from '../../domain/repositories/problem-attachment.repository';

interface SummaryRow {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploaderId: string;
  uploaderName: string;
  createdAt: Date;
}

const SUMMARY_COLUMNS = `
  a.id, a.file_name AS "fileName", a.mime_type AS "mimeType",
  a.size_bytes AS "sizeBytes", u.id AS "uploaderId",
  u.name AS "uploaderName", a.created_at AS "createdAt"`;

const INSERT_SQL = `
  WITH inserted AS (
    INSERT INTO problem_attachments (
      problem_id, uploaded_by, file_name, mime_type, size_bytes, content, created_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())
    RETURNING *
  )
  SELECT ${SUMMARY_COLUMNS} FROM inserted a JOIN users u ON u.id = a.uploaded_by;`;

const LIST_SQL = `
  SELECT ${SUMMARY_COLUMNS}
  FROM problem_attachments a
  JOIN users u ON u.id = a.uploaded_by
  WHERE a.problem_id = $1
  ORDER BY a.created_at DESC, a.id DESC;`;

const FILE_SQL = `
  SELECT file_name AS "fileName", mime_type AS "mimeType", content
  FROM problem_attachments WHERE problem_id = $1 AND id = $2;`;

const UPLOADER_SQL = `
  SELECT uploaded_by AS "uploadedBy"
  FROM problem_attachments WHERE problem_id = $1 AND id = $2;`;

const DELETE_SQL = 'DELETE FROM problem_attachments WHERE problem_id = $1 AND id = $2;';

const toSummary = (row: SummaryRow): ProblemAttachmentSummary => ({
  id: row.id,
  fileName: row.fileName,
  mimeType: row.mimeType,
  sizeBytes: Number(row.sizeBytes),
  uploader: { id: row.uploaderId, name: row.uploaderName },
  createdAt: row.createdAt,
});

@Injectable()
export class PgProblemAttachmentRepository implements ProblemAttachmentRepository {
  constructor(
    @InjectRepository(ProblemAttachment)
    private readonly attachments: Repository<ProblemAttachment>,
  ) {}

  async create(attachment: ProblemAttachment): Promise<ProblemAttachmentSummary> {
    const rows = await this.attachments.query<SummaryRow[]>(INSERT_SQL, [
      attachment.problemId,
      attachment.uploadedBy,
      attachment.fileName,
      attachment.mimeType,
      attachment.sizeBytes,
      attachment.content,
    ]);
    return toSummary(requireFirstRow(rows, 'Failed to persist problem attachment.'));
  }

  async listByProblem(problemId: string): Promise<ProblemAttachmentSummary[]> {
    const rows = await this.attachments.query<SummaryRow[]>(LIST_SQL, [problemId]);
    return rows.map(toSummary);
  }

  async findFile(problemId: string, attachmentId: string): Promise<ProblemAttachmentFile | null> {
    const rows = await this.attachments.query<ProblemAttachmentFile[]>(FILE_SQL, [
      problemId,
      attachmentId,
    ]);
    return firstRowOrNull(rows);
  }

  async findUploader(problemId: string, attachmentId: string): Promise<string | null> {
    const rows = await this.attachments.query<{ uploadedBy: string }[]>(UPLOADER_SQL, [
      problemId,
      attachmentId,
    ]);
    return firstRowOrNull(rows)?.uploadedBy ?? null;
  }

  async delete(problemId: string, attachmentId: string): Promise<void> {
    await this.attachments.query(DELETE_SQL, [problemId, attachmentId]);
  }
}
