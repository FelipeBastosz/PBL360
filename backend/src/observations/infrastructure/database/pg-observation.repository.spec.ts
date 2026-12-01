import type { Repository } from 'typeorm';
import { Observation } from '../../domain/entities/observation.entity';
import { PgObservationRepository } from './pg-observation.repository';

interface ObservationsDouble {
  query?: jest.Mock;
  update?: jest.Mock;
  delete?: jest.Mock;
}

const repositoryWith = (double: ObservationsDouble) =>
  new PgObservationRepository(double as unknown as Repository<Observation>);

describe('PgObservationRepository', () => {
  const row = {
    id: 'o1',
    sessionId: 'sess1',
    studentId: 's1',
    authorId: 't1',
    text: 'Observação',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    tags: [{ id: 'tag1', name: 'Participação' }],
  };

  it('returns a registration context or its empty defaults', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ studentEnrolled: true, usableTags: ['tag1'] }])
      .mockResolvedValueOnce([]);
    const repository = repositoryWith({ query });

    await expect(repository.findRegistrationContext('r1', 's1', 't1', ['tag1'])).resolves.toEqual({
      studentEnrolled: true,
      usableTags: ['tag1'],
    });
    await expect(repository.findRegistrationContext('r1', 's1', 't1', [])).resolves.toEqual({
      studentEnrolled: false,
      usableTags: [],
    });
  });

  it('creates observations with linked tag ids', async () => {
    const query = jest.fn().mockResolvedValue([{ id: 'o1', createdAt: row.createdAt }]);
    const repository = repositoryWith({ query });
    const observation = Object.assign(new Observation(), {
      sessionId: 'sess1',
      studentId: 's1',
      authorId: 't1',
      text: 'Observação',
      tags: [{ id: 'tag1', name: 'Participação' }],
    });

    await expect(repository.create(observation)).resolves.toMatchObject({
      id: 'o1',
      createdAt: row.createdAt,
    });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('WITH created AS'), [
      'sess1',
      's1',
      't1',
      'Observação',
      ['tag1'],
    ]);
  });

  describe('findById', () => {
    it('returns the observation with its tags', async () => {
      const repository = repositoryWith({ query: jest.fn().mockResolvedValueOnce([row]) });

      await expect(repository.findById('o1')).resolves.toMatchObject({ id: 'o1', tags: row.tags });
    });

    it('returns null for an unknown observation', async () => {
      const repository = repositoryWith({ query: jest.fn().mockResolvedValueOnce([]) });

      await expect(repository.findById('missing')).resolves.toBeNull();
    });
  });

  it('updates only the observation text', async () => {
    const update = jest.fn();
    const observation = Object.assign(new Observation(), { id: 'o1', text: 'Atualizada' });

    await expect(repositoryWith({ update }).updateText(observation)).resolves.toBeUndefined();
    expect(update).toHaveBeenCalledWith('o1', { text: 'Atualizada' });
  });

  it('deletes the observation by id', async () => {
    const deleteRow = jest.fn();

    await expect(repositoryWith({ delete: deleteRow }).delete('o1')).resolves.toBeUndefined();
    expect(deleteRow).toHaveBeenCalledWith('o1');
  });

  it('lists the observations of a student in a session', async () => {
    const repository = repositoryWith({ query: jest.fn().mockResolvedValueOnce([row]) });

    await expect(repository.findForStudentInSession('sess1', 's1')).resolves.toMatchObject([
      { id: 'o1' },
    ]);
  });
});
