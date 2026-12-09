import { QueryFailedError, type EntityManager, type Repository } from 'typeorm';
import { ConflictError } from '@/shared/errors/application.error';
import { User } from '../../domain/entities/user.entity';
import { UserType } from '../../domain/enums/user-type.enum';
import { PgUserRepository } from './pg-user.repository';

describe('PgUserRepository', () => {
  const row = {
    id: 'u1',
    name: 'Tutor',
    email: 'tutor@uefs.br',
    passwordHash: 'hash',
    registrationNumber: null,
    hasPhoto: false,
    type: UserType.TUTOR,
    active: true,
    tokenVersion: 2,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  const makeUser = (
    id?: string,
    pendingPhoto: { content: Buffer; mimeType: string } | null = null,
  ) =>
    Object.assign(new User(), {
      id,
      name: 'Tutor',
      email: 'tutor@uefs.br',
      passwordHash: 'hash',
      registrationNumber: null,
      type: UserType.TUTOR,
      active: false,
      tokenVersion: 0,
      pendingPhoto,
    });
  const setup = () => {
    const manager = { query: jest.fn() };
    const transaction = jest.fn(async (operation: (manager: EntityManager) => Promise<unknown>) =>
      operation(manager as unknown as EntityManager),
    );
    const create = jest.fn((input: unknown) => input);
    const query = jest.fn();
    const repository = new PgUserRepository({
      create,
      query,
      manager: { transaction },
    } as unknown as Repository<User>);
    return { repository, manager, transaction, create, query };
  };

  describe('lookups', () => {
    it('searches tutors by name or email', async () => {
      const searchResults = [{ id: 'u1', name: 'Tutor', email: 'tutor@uefs.br' }];
      const { repository, query } = setup();
      query.mockResolvedValueOnce(searchResults);

      await expect(repository.searchTutors('tutor')).resolves.toEqual(searchResults);
      expect(query).toHaveBeenCalledWith(expect.stringContaining("type = 'TUTOR'"), ['tutor']);
    });

    it('finds a user by email', async () => {
      const { repository, query } = setup();
      query.mockResolvedValueOnce([row]);

      await expect(repository.findByEmail('tutor@uefs.br')).resolves.toMatchObject({
        id: 'u1',
        hasPhoto: false,
      });
      expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE email = $1'), [
        'tutor@uefs.br',
      ]);
    });

    it('returns null for an unknown user id', async () => {
      const { repository, query } = setup();
      query.mockResolvedValueOnce([]);

      await expect(repository.findById('missing')).resolves.toBeNull();
      expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE id = $1'), ['missing']);
    });
  });

  describe('updateName', () => {
    it('returns the renamed user built from the updated row', async () => {
      const { repository, create, query } = setup();
      query.mockResolvedValueOnce([[row], 1]);

      await expect(repository.updateName('u1', 'Novo nome')).resolves.toMatchObject({ id: 'u1' });
      expect(create).toHaveBeenCalledWith(row);
    });

    it('rejects renaming a missing user', async () => {
      const { repository, query } = setup();
      query.mockResolvedValueOnce([[], 0]);

      await expect(repository.updateName('missing', 'Novo nome')).rejects.toThrow(
        'User missing not found.',
      );
    });
  });

  describe('save', () => {
    it('inserts a new user', async () => {
      const { repository, manager } = setup();
      manager.query.mockResolvedValueOnce([row]);

      await expect(repository.save(makeUser())).resolves.toMatchObject({
        id: 'u1',
        hasPhoto: false,
      });
      expect(manager.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO users'), [
        'Tutor',
        'tutor@uefs.br',
        'hash',
        null,
        UserType.TUTOR,
        false,
        0,
      ]);
    });

    it('updates an existing user', async () => {
      const { repository, manager } = setup();
      manager.query.mockResolvedValueOnce([[row], 1]);

      await expect(repository.save(makeUser('u1'))).resolves.toMatchObject({ id: 'u1' });
      expect(manager.query).toHaveBeenLastCalledWith(expect.stringContaining('UPDATE users'), [
        'u1',
        'Tutor',
        'tutor@uefs.br',
        'hash',
        null,
        UserType.TUTOR,
        false,
        0,
      ]);
    });

    it('persists the pending photo of the saved user', async () => {
      const { repository, manager } = setup();
      const content = Buffer.from('photo');
      manager.query.mockResolvedValueOnce([row]).mockResolvedValueOnce(undefined);

      await expect(
        repository.save(makeUser(undefined, { content, mimeType: 'image/png' })),
      ).resolves.toMatchObject({ hasPhoto: true });
      expect(manager.query).toHaveBeenLastCalledWith(
        expect.stringContaining('INSERT INTO user_photos'),
        ['u1', content, 'image/png'],
      );
    });
  });

  describe('saveWithTermAcceptance', () => {
    it('saves the user with the acceptance of the current term', async () => {
      const { repository, manager } = setup();
      manager.query
        .mockResolvedValueOnce([{ id: 'term1' }])
        .mockResolvedValueOnce([row])
        .mockResolvedValueOnce(undefined);

      await expect(
        repository.saveWithTermAcceptance(makeUser(), 'term1', '1.2'),
      ).resolves.toMatchObject({ id: 'u1' });
      expect(manager.query).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('is_current = TRUE'),
        ['term1', '1.2'],
      );
      expect(manager.query).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('INSERT INTO user_term_acceptances'),
        ['u1', 'term1', '1.2'],
      );
    });

    it('rejects a term version that is not the current one', async () => {
      const { repository, manager } = setup();
      manager.query.mockResolvedValueOnce([]);

      await expect(repository.saveWithTermAcceptance(makeUser(), 'term1', 'old')).rejects.toThrow(
        new ConflictError('A versão dos termos enviada não corresponde à versão vigente.'),
      );
    });
  });

  describe('transaction failures', () => {
    it('translates a duplicated email into a conflict', async () => {
      const emailError = new QueryFailedError('insert', [], {
        code: '23505',
        constraint: 'uq_users_email',
      });
      const { repository, transaction } = setup();
      transaction.mockRejectedValueOnce(emailError);

      await expect(repository.save(makeUser())).rejects.toThrow(
        new ConflictError('Já existe uma conta cadastrada com este e-mail.'),
      );
    });

    it('rethrows unrelated transaction failures', async () => {
      const unexpected = new Error('database unavailable');
      const { repository, transaction } = setup();
      transaction.mockRejectedValueOnce(unexpected);

      await expect(repository.save(makeUser())).rejects.toBe(unexpected);
    });
  });
});
