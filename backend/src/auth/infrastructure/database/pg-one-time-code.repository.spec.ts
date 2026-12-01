import type { EntityManager, Repository } from 'typeorm';
import { EmailVerificationCode } from '../../domain/entities/email-verification-code.entity';
import type { PasswordResetCode } from '../../domain/entities/password-reset-code.entity';
import { MAX_CODE_ATTEMPTS } from '../../domain/entities/one-time-code';
import { PgEmailVerificationCodeRepository } from './pg-email-verification-code.repository';
import { PgOneTimeCodeRepository } from './pg-one-time-code.repository';
import { PgPasswordResetCodeRepository } from './pg-password-reset-code.repository';

const createRepository = () => {
  const manager = { query: jest.fn().mockResolvedValue(undefined) };
  const repository = {
    manager: {
      transaction: jest.fn(async (callback: (manager: EntityManager) => Promise<void>) =>
        callback(manager as unknown as EntityManager),
      ),
    },
    query: jest.fn<(...args: unknown[]) => Promise<unknown>>(),
    create: jest.fn((row: unknown) => row),
  };

  return { manager, repository };
};

const emailCodesWith = (repository: ReturnType<typeof createRepository>['repository']) =>
  new PgEmailVerificationCodeRepository(repository as unknown as Repository<EmailVerificationCode>);

const queryParameters = (query: jest.Mock) => query.mock.calls.map((call: unknown[]) => call[1]);

describe('Postgres one-time-code repositories', () => {
  describe('replacing the pending code', () => {
    const replace = async () => {
      const { manager, repository } = createRepository();
      const code = EmailVerificationCode.issue({
        userId: 'user-1',
        email: 'ana@example.com',
        code: '123456',
        expiresInMinutes: 10,
      });

      await emailCodesWith(repository).replacePendingFor(code);

      return { manager, repository, code };
    };

    it('runs the replacement inside a single transaction', async () => {
      const { repository } = await replace();

      expect(repository.manager.transaction.mock.calls).toHaveLength(1);
    });

    it('expires the previous codes before inserting the replacement', async () => {
      const { manager, code } = await replace();

      expect(queryParameters(manager.query)).toEqual([
        ['user-1'],
        [code.id, code.userId, code.email, code.codeHash, code.expiresAt, code.createdAt],
      ]);
    });
  });

  describe('finding the pending code', () => {
    const row = {
      id: 'code-1',
      userId: 'user-1',
      email: 'ana@example.com',
      codeHash: 'hash',
      expiresAt: new Date(),
      createdAt: new Date(),
      usedAt: null,
      attempts: 0,
    };

    it('returns the newest pending code built by the repository', async () => {
      const { repository } = createRepository();
      repository.query.mockResolvedValueOnce([row]);

      await expect(emailCodesWith(repository).findPendingByUserId('user-1')).resolves.toBe(row);
      expect(repository.create.mock.calls).toEqual([[row]]);
    });

    it('queries the pending code of the given user', async () => {
      const { repository } = createRepository();
      repository.query.mockResolvedValueOnce([row]);

      await emailCodesWith(repository).findPendingByUserId('user-1');

      expect(queryParameters(repository.query)).toEqual([['user-1']]);
    });

    it('returns null when no pending code exists', async () => {
      const { repository } = createRepository();
      repository.query.mockResolvedValueOnce([]);

      await expect(emailCodesWith(repository).findPendingByUserId('user-1')).resolves.toBeNull();
    });
  });

  describe('attempts', () => {
    it.each([
      { rows: [[{ id: 'code-1' }], 1], consumed: true },
      { rows: [[], 0], consumed: false },
    ])('reports consumed=$consumed for an attempt update', async ({ rows, consumed }) => {
      const { repository } = createRepository();
      repository.query.mockResolvedValueOnce(rows);

      await expect(emailCodesWith(repository).consumeAttempt('code-1')).resolves.toBe(consumed);
    });

    it('limits the attempts to the configured maximum', async () => {
      const { repository } = createRepository();
      repository.query.mockResolvedValueOnce([[], 0]);

      await emailCodesWith(repository).consumeAttempt('code-1');

      expect(queryParameters(repository.query)).toEqual([['code-1', MAX_CODE_ATTEMPTS]]);
    });

    it.each([
      { rows: [[{ id: 'code-1' }], 1], used: true },
      { rows: [[], 0], used: false },
    ])('reports used=$used when marking a code as used', async ({ rows, used }) => {
      const { repository } = createRepository();
      repository.query.mockResolvedValueOnce(rows);

      await expect(emailCodesWith(repository).markAsUsed('code-1')).resolves.toBe(used);
      expect(queryParameters(repository.query)).toEqual([['code-1']]);
    });
  });

  describe('issue history', () => {
    it('returns the issue history of the user', async () => {
      const { repository } = createRepository();
      const history = { lastIssuedAt: new Date(), issuedInLastHour: 2 };
      repository.query.mockResolvedValue([history]);

      await expect(emailCodesWith(repository).issueHistoryFor('user-1')).resolves.toBe(history);
      expect(queryParameters(repository.query)).toEqual([['user-1']]);
    });
  });

  describe('tables', () => {
    it('stores email verification codes in their own table', () => {
      const { repository } = createRepository();

      expect(emailCodesWith(repository)).toMatchObject({ table: 'email_verification_codes' });
    });

    it('stores password reset codes in their own table', async () => {
      const { repository } = createRepository();
      const resetCodes = new PgPasswordResetCodeRepository(
        repository as unknown as Repository<PasswordResetCode>,
      );
      repository.query.mockResolvedValue([]);

      await expect(resetCodes.findPendingByUserId('user-2')).resolves.toBeNull();
      expect(resetCodes).toMatchObject({ table: 'password_reset_codes' });
    });

    it('keeps the generic repository available for other one-time-code types', () => {
      class TestRepository extends PgOneTimeCodeRepository<EmailVerificationCode> {
        constructor(repository: Repository<EmailVerificationCode>) {
          super(repository, 'test_codes');
        }
      }

      const { repository } = createRepository();
      expect(
        new TestRepository(repository as unknown as Repository<EmailVerificationCode>),
      ).toBeInstanceOf(PgOneTimeCodeRepository);
    });
  });
});
