import type { EntityManager } from 'typeorm';
import { stub } from '@/shared/testing/stub';
import { readReceivedGradeChanges } from './received-grade-changes.reads';

describe('readReceivedGradeChanges', () => {
  const changedAt = new Date('2026-10-14T12:00:00.000Z');
  let query: jest.Mock;
  let manager: EntityManager;

  beforeEach(() => {
    query = jest.fn();
    manager = stub<EntityManager>({ query });
  });

  it('indexes the grade changes by session', async () => {
    query.mockResolvedValue([
      { sessionId: 'session-1', justification: 'Revisão da nota', changedAt },
      { sessionId: 'session-2', justification: 'Ajuste por pares', changedAt },
    ]);

    const changes = await readReceivedGradeChanges(manager, 'problem-1', 'student-1');

    expect([...changes.entries()]).toEqual([
      ['session-1', { justification: 'Revisão da nota', changedAt }],
      ['session-2', { justification: 'Ajuste por pares', changedAt }],
    ]);
  });

  it('trims the justification text', async () => {
    query.mockResolvedValue([{ sessionId: 'session-1', justification: '  Revisão  ', changedAt }]);

    const changes = await readReceivedGradeChanges(manager, 'problem-1', 'student-1');

    expect(changes.get('session-1')?.justification).toBe('Revisão');
  });

  it.each([
    ['missing', null],
    ['blank', '   '],
  ])('reports a %s justification as null', async (_case, justification) => {
    query.mockResolvedValue([{ sessionId: 'session-1', justification, changedAt }]);

    const changes = await readReceivedGradeChanges(manager, 'problem-1', 'student-1');

    expect(changes.get('session-1')?.justification).toBeNull();
  });

  it('returns an empty map when the student has no grade changes', async () => {
    query.mockResolvedValue([]);

    await expect(readReceivedGradeChanges(manager, 'problem-1', 'student-1')).resolves.toEqual(
      new Map(),
    );
  });

  it('queries the changes of the student in the problem', async () => {
    query.mockResolvedValue([]);

    await readReceivedGradeChanges(manager, 'problem-1', 'student-1');

    expect(query).toHaveBeenCalledWith(expect.any(String), ['problem-1', 'student-1']);
  });
});
