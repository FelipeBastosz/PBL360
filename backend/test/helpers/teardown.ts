import type { DataSource, QueryRunner } from 'typeorm';
import { cleanDatabase } from './fixtures';

export const teardown = async (
  app: { close: () => Promise<void> } | undefined,
  dataSource: DataSource | undefined,
): Promise<void> => {
  try {
    if (dataSource?.isInitialized) await cleanDatabase(dataSource);
  } finally {
    await app?.close();
  }
};

export const rollbackAndRelease = async (queryRunner: QueryRunner): Promise<void> => {
  try {
    if (queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
  } finally {
    await queryRunner.release();
  }
};
