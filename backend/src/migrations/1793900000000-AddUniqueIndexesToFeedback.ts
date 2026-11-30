import type { MigrationInterface, QueryRunner } from 'typeorm';

const DEDUPLICATE_FEEDBACKS_SQL = `
  WITH ranked AS (
    SELECT
      id,
      ROW_NUMBER() OVER (
        PARTITION BY
          escopo,
          CASE WHEN escopo IN ('PROBLEMA', 'ALUNO') THEN problema_id ELSE NULL END,
          CASE WHEN escopo IN ('SESSAO', 'ALUNO') THEN destinatario_id ELSE NULL END,
          CASE WHEN escopo IN ('SESSAO', 'ALUNO') THEN sessao_id ELSE NULL END
        ORDER BY COALESCE(editado_em, criado_em) DESC, criado_em DESC, id DESC
      ) AS rn
    FROM feedback
  ),
  duplicates AS (
    SELECT id FROM ranked WHERE rn > 1
  ),
  deleted_revisions AS (
    DELETE FROM feedback_revisions
    WHERE feedback_id IN (SELECT id FROM duplicates)
  )
  DELETE FROM feedback
  WHERE id IN (SELECT id FROM duplicates);
`;

export class AddUniqueIndexesToFeedback1793900000000 implements MigrationInterface {
  name = 'AddUniqueIndexesToFeedback1793900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(DEDUPLICATE_FEEDBACKS_SQL);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_feedback_problem_general"
      ON "feedback" ("problema_id")
      WHERE "escopo" = 'PROBLEMA';
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_feedback_session_student"
      ON "feedback" ("sessao_id", "destinatario_id")
      WHERE "escopo" = 'SESSAO';
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_feedback_student_problem_null_session"
      ON "feedback" ("problema_id", "destinatario_id")
      WHERE "escopo" = 'ALUNO' AND "sessao_id" IS NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_feedback_student_problem_session"
      ON "feedback" ("problema_id", "destinatario_id", "sessao_id")
      WHERE "escopo" = 'ALUNO' AND "sessao_id" IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_feedback_student_problem_session";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_feedback_student_problem_null_session";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_feedback_session_student";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_feedback_problem_general";`);
  }
}
