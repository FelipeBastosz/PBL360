import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowReusingDeactivatedBehaviorTagNames1794000000000 implements MigrationInterface {
  name = 'AllowReusingDeactivatedBehaviorTagNames1794000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "behavior_tags" DROP CONSTRAINT "uq_behavior_tags_tutor_name";
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_behavior_tags_tutor_name_active"
      ON "behavior_tags" ("tutor_id", "name")
      WHERE "active" = TRUE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "uq_behavior_tags_tutor_name_active";
    `);

    await queryRunner.query(`
      ALTER TABLE "behavior_tags"
      ADD CONSTRAINT "uq_behavior_tags_tutor_name" UNIQUE ("tutor_id", "name");
    `);
  }
}
