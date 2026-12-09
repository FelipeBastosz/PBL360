import type { EntityManager, Repository } from 'typeorm';
import { stub } from '@/shared/testing/stub';
import type { ProblemDelivery } from '../../domain/entities/problem-delivery.entity';
import { PgProblemDeliveryRepository } from './pg-problem-delivery.repository';

describe('PgProblemDeliveryRepository', () => {
  const submittedAt = new Date('2026-10-14T12:00:00.000Z');
  const row = {
    id: 'delivery-1',
    url: 'https://example.com/entrega',
    authorId: 'student-1',
    authorName: 'Ana',
    submittedAt,
  };
  const summary = {
    id: 'delivery-1',
    url: 'https://example.com/entrega',
    submittedBy: { id: 'student-1', name: 'Ana' },
    submittedAt,
  };
  const delivery = stub<ProblemDelivery>({
    roomId: 'room-1',
    problemId: 'problem-1',
    submittedBy: 'student-1',
    url: 'https://example.com/entrega',
  });
  let query: jest.Mock;
  let managerQuery: jest.Mock;
  let repository: PgProblemDeliveryRepository;

  beforeEach(() => {
    query = jest.fn();
    managerQuery = jest.fn();
    const manager = stub<EntityManager>({ query: managerQuery });
    repository = new PgProblemDeliveryRepository(
      stub<Repository<ProblemDelivery>>({
        query,
        manager: {
          transaction: (work: (entityManager: EntityManager) => Promise<unknown>) => work(manager),
        },
      }),
    );
  });

  describe('registerForStudent', () => {
    beforeEach(() => {
      managerQuery
        .mockResolvedValueOnce([{ room_id: 'room-1' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([row]);
    });

    it('returns the summary of the registered delivery', async () => {
      await expect(repository.registerForStudent(delivery)).resolves.toEqual(summary);
    });

    it('locks the membership, replaces the previous delivery and inserts the new one in order', async () => {
      await repository.registerForStudent(delivery);

      expect(managerQuery.mock.calls).toEqual([
        [expect.stringContaining('FOR UPDATE'), ['room-1', 'student-1']],
        [expect.stringContaining('SET replaced_at = now()'), ['problem-1', 'student-1']],
        [
          expect.stringContaining('INSERT INTO problem_deliveries'),
          ['room-1', 'problem-1', 'student-1', 'https://example.com/entrega'],
        ],
      ]);
    });

    it('fails when the insert returns no row', async () => {
      managerQuery.mockReset();
      managerQuery.mockResolvedValue([]);

      await expect(repository.registerForStudent(delivery)).rejects.toThrow(
        'Failed to persist problem delivery.',
      );
    });
  });

  describe('listActiveByProblem', () => {
    it('maps the active deliveries of the problem', async () => {
      query.mockResolvedValue([row]);

      await expect(repository.listActiveByProblem('problem-1')).resolves.toEqual([summary]);
      expect(query).toHaveBeenCalledWith(expect.stringContaining('replaced_at IS NULL'), [
        'problem-1',
      ]);
    });

    it('returns an empty list when nobody delivered', async () => {
      query.mockResolvedValue([]);

      await expect(repository.listActiveByProblem('problem-1')).resolves.toEqual([]);
    });
  });

  describe('findActiveByProblemAndStudent', () => {
    it('returns the active delivery of the student', async () => {
      query.mockResolvedValue([row]);

      await expect(
        repository.findActiveByProblemAndStudent('problem-1', 'student-1'),
      ).resolves.toEqual(summary);
      expect(query).toHaveBeenCalledWith(expect.stringContaining('LIMIT 1'), [
        'problem-1',
        'student-1',
      ]);
    });

    it('returns null when the student has no active delivery', async () => {
      query.mockResolvedValue([]);

      await expect(
        repository.findActiveByProblemAndStudent('problem-1', 'student-1'),
      ).resolves.toBeNull();
    });
  });
});
