import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProblemAttachments1793800000000 implements MigrationInterface {
  name = 'CreateProblemAttachments1793800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE problem_attachments (
        id UUID NOT NULL DEFAULT gen_random_uuid(),
        problem_id UUID NOT NULL,
        uploaded_by UUID NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(50) NOT NULL,
        size_bytes INTEGER NOT NULL,
        content BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT pk_problem_attachments PRIMARY KEY (id),
        CONSTRAINT fk_problem_attachments_problem
          FOREIGN KEY (problem_id) REFERENCES problems(id) ON DELETE CASCADE,
        CONSTRAINT fk_problem_attachments_uploader
          FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT ck_problem_attachments_mime_type CHECK (mime_type = 'application/pdf'),
        CONSTRAINT ck_problem_attachments_size
          CHECK (octet_length(content) BETWEEN 1 AND 10485760)
      );

      CREATE INDEX idx_problem_attachments_problem
        ON problem_attachments(problem_id, created_at);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS problem_attachments;`);
  }
}
