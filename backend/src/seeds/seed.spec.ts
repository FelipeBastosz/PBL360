import type { DataSource, Repository } from 'typeorm';
import { Logger } from '@nestjs/common';
import {
  DEFAULT_PASSWORD,
  handleSeedError,
  runSeed,
  seedCommitmentTermAcceptances,
  seedUser,
} from './seed';
import { SEED_USERS } from './seed-users';

const TEST_ENV = { NODE_ENV: 'test', BCRYPT_ROUNDS: '4' };
import { BehaviorTag } from '@/behavior-tags/domain/entities/behavior-tag.entity';
import { User } from '@/users/domain/entities/user.entity';
import { UserPhoto } from '@/users/domain/entities/user-photo.entity';
import { UserType } from '@/users/domain/enums/user-type.enum';

describe('seed.ts', () => {
  let mockUserRepo: jest.Mocked<Pick<Repository<User>, 'findOneBy' | 'save'>>;
  let mockPhotoRepo: jest.Mocked<Pick<Repository<UserPhoto>, 'save'>>;
  let mockTagRepo: jest.Mocked<Pick<Repository<BehaviorTag>, 'findOneBy' | 'save'>>;
  let mockDataSource: jest.Mocked<
    Pick<DataSource, 'getRepository' | 'initialize' | 'destroy' | 'query'>
  > & { isInitialized: boolean };

  beforeEach(() => {
    mockUserRepo = {
      findOneBy: jest.fn(),
      save: jest.fn(),
    };
    mockPhotoRepo = { save: jest.fn() };
    mockTagRepo = { findOneBy: jest.fn().mockResolvedValue(null), save: jest.fn() };

    mockDataSource = {
      isInitialized: false,
      getRepository: jest.fn().mockImplementation(
        (entity: unknown) =>
          new Map<unknown, unknown>([
            [UserPhoto, mockPhotoRepo],
            [BehaviorTag, mockTagRepo],
          ]).get(entity) ?? mockUserRepo,
      ),
      initialize: jest.fn().mockImplementation(() => {
        mockDataSource.isInitialized = true;
        return Promise.resolve();
      }),
      query: jest.fn().mockResolvedValue([{ id: 'term-1', version: '1.2' }]),
      destroy: jest.fn().mockImplementation(() => {
        mockDataSource.isInitialized = false;
        return Promise.resolve();
      }),
    };
  });

  describe('seedUser', () => {
    it('creates a new user when email is not present in database', async () => {
      mockUserRepo.findOneBy.mockResolvedValueOnce(null);
      mockUserRepo.save.mockResolvedValueOnce(new User());

      const data = SEED_USERS[0]!;
      const result = await seedUser(
        data,
        'hashed-password',
        mockDataSource as unknown as DataSource,
      );

      expect(result).toBe(true);
      expect(mockUserRepo.findOneBy).toHaveBeenCalledWith({ email: data.email });
      expect(mockUserRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          name: data.name,
          email: data.email,
          type: UserType.TUTOR,
        }),
      );
    });

    it('stores a placeholder photo for every seeded student', async () => {
      mockUserRepo.findOneBy.mockResolvedValueOnce(null);
      mockUserRepo.save.mockResolvedValueOnce(Object.assign(new User(), { id: 'student-1' }));

      await seedUser(SEED_USERS[2]!, 'hashed-password', mockDataSource as unknown as DataSource);

      expect(mockPhotoRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'student-1', mimeType: 'image/png' }),
      );
    });

    it('stores no photo for a tutor', async () => {
      mockUserRepo.findOneBy.mockResolvedValueOnce(null);
      mockUserRepo.save.mockResolvedValueOnce(new User());

      await seedUser(SEED_USERS[0]!, 'hashed-password', mockDataSource as unknown as DataSource);

      expect(mockPhotoRepo.save).not.toHaveBeenCalled();
    });

    it('skips creation when email is already registered', async () => {
      mockUserRepo.findOneBy.mockResolvedValueOnce(new User());

      const data = SEED_USERS[2]!;
      const result = await seedUser(
        data,
        'hashed-password',
        mockDataSource as unknown as DataSource,
      );

      expect(result).toBe(false);
      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });

    it('skips creation when registrationNumber is already registered', async () => {
      mockUserRepo.findOneBy.mockResolvedValueOnce(null).mockResolvedValueOnce(new User());

      const data = SEED_USERS[2]!;
      const result = await seedUser(
        data,
        'hashed-password',
        mockDataSource as unknown as DataSource,
      );

      expect(result).toBe(false);
      expect(mockUserRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('seedCommitmentTermAcceptances', () => {
    it('accepts the current term for all seeded users except the designated test user', async () => {
      await seedCommitmentTermAcceptances(mockDataSource as unknown as DataSource);

      expect(mockDataSource.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('INSERT INTO user_term_acceptances'),
        [
          SEED_USERS.filter((user) => user.acceptsCommitmentTerm !== false).map(
            (user) => user.email,
          ),
          'term-1',
        ],
      );
      expect(mockDataSource.query).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('DELETE FROM user_term_acceptances'),
        ['term-1', ['sem-aceite@uefs.br']],
      );
    });

    it('fails explicitly when no current commitment term exists', async () => {
      mockDataSource.query.mockResolvedValueOnce([]);

      await expect(
        seedCommitmentTermAcceptances(mockDataSource as unknown as DataSource),
      ).rejects.toThrow('no current commitment term was found');
      expect(mockDataSource.query).toHaveBeenCalledTimes(1);
    });
  });

  describe('runSeed', () => {
    it('initializes data source, seeds all users, and destroys connection', async () => {
      mockUserRepo.findOneBy.mockResolvedValue(null);
      mockUserRepo.save.mockResolvedValue(new User());

      await runSeed(mockDataSource as unknown as DataSource, TEST_ENV);

      expect(mockDataSource.initialize).toHaveBeenCalled();
      expect(mockUserRepo.save).toHaveBeenCalledTimes(SEED_USERS.length);
      expect(mockDataSource.destroy).toHaveBeenCalled();
    });

    it('does not re-initialize or destroy if data source is already initialized', async () => {
      mockDataSource.isInitialized = true;
      mockUserRepo.findOneBy.mockResolvedValue(null);
      mockUserRepo.save.mockResolvedValue(new User());

      await runSeed(mockDataSource as unknown as DataSource, TEST_ENV);

      expect(mockDataSource.initialize).not.toHaveBeenCalled();
      expect(mockDataSource.destroy).not.toHaveBeenCalled();
    });

    it('refuses to run in production', async () => {
      await expect(
        runSeed(mockDataSource as unknown as DataSource, { NODE_ENV: 'production' }),
      ).rejects.toThrow('never runs in production');

      expect(mockDataSource.initialize).not.toHaveBeenCalled();
    });

    it('destroys the connection even when seeding a user fails', async () => {
      mockUserRepo.findOneBy.mockRejectedValue(new Error('connection lost'));

      await expect(runSeed(mockDataSource as unknown as DataSource, TEST_ENV)).rejects.toThrow(
        'connection lost',
      );

      expect(mockDataSource.destroy).toHaveBeenCalled();
    });
  });

  describe('handleSeedError', () => {
    it('logs an Error stack and exits with a failing status', () => {
      const error = new Error('seed failed');
      const loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const exit = jest.spyOn(process, 'exit').mockImplementation(() => {
        throw new Error('process.exit');
      });

      expect(() => handleSeedError(error)).toThrow('process.exit');
      expect(loggerError).toHaveBeenCalledWith('Error seeding database', error.stack);
      expect(exit).toHaveBeenCalledWith(1);

      loggerError.mockRestore();
      exit.mockRestore();
    });

    it('logs non-Error values and exits with a failing status', () => {
      const loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const exit = jest.spyOn(process, 'exit').mockImplementation(() => {
        throw new Error('process.exit');
      });

      expect(() => handleSeedError('seed failed')).toThrow('process.exit');
      expect(loggerError).toHaveBeenCalledWith('Error seeding database', 'seed failed');
      expect(exit).toHaveBeenCalledWith(1);

      loggerError.mockRestore();
      exit.mockRestore();
    });
  });

  describe('SEED_USERS constants', () => {
    it('contains default password and initial users for tutors and students', () => {
      expect(DEFAULT_PASSWORD).toBe('senha-secreta');
      expect(SEED_USERS.length).toBeGreaterThanOrEqual(4);

      const tutors = SEED_USERS.filter((u) => u.type === UserType.TUTOR);
      const students = SEED_USERS.filter((u) => u.type === UserType.STUDENT);

      expect(tutors.length).toBeGreaterThan(0);
      expect(students.length).toBeGreaterThan(0);
    });
  });
});
