import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFavoriteColorsToUserPreferences1794100000000 implements MigrationInterface {
  name = 'AddFavoriteColorsToUserPreferences1794100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE user_preferences
        ADD COLUMN favorite_colors TEXT[] NOT NULL DEFAULT '{}',
        ADD CONSTRAINT chk_user_preferences_favorite_colors_max
          CHECK (cardinality(favorite_colors) <= 10);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE user_preferences
        DROP CONSTRAINT chk_user_preferences_favorite_colors_max,
        DROP COLUMN favorite_colors;
    `);
  }
}
