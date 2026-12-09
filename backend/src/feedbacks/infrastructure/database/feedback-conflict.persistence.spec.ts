import type { DataSource } from 'typeorm';
import { stub } from '@/shared/testing/stub';
import { Feedback } from '../../domain/entities/feedback.entity';
import { FeedbackScope } from '../../domain/enums/feedback-scope.enum';
import { resolveFeedbackInsertConflict } from './feedback-conflict.persistence';

describe('resolveFeedbackInsertConflict', () => {
  const row = {
    id: 'feedback-1',
    authorId: 'teacher-1',
    problemId: 'problem-1',
    recipientId: 'student-1',
    sessionId: null,
    scope: FeedbackScope.STUDENT,
    score: '8.5',
    text: 'Bom trabalho',
    createdAt: new Date('2026-01-01T10:00:00Z'),
    editedAt: null,
  };
  let managerQuery: jest.Mock;
  let dataSource: DataSource;

  const incoming = (overrides: Partial<Feedback> = {}) =>
    Object.assign(
      Feedback.create({
        authorId: 'teacher-2',
        problemId: 'problem-1',
        recipientId: 'student-1',
        scope: FeedbackScope.STUDENT,
        score: 9,
        text: 'Texto concorrente',
      }),
      overrides,
    );

  beforeEach(() => {
    managerQuery = jest.fn();
    dataSource = stub<DataSource>({
      transaction: (work: (manager: unknown) => Promise<unknown>) => work({ query: managerQuery }),
    });
  });

  describe('when no feedback exists yet', () => {
    beforeEach(() => {
      managerQuery.mockResolvedValueOnce([]).mockResolvedValueOnce([row]);
    });

    it.each<[string, Partial<Feedback>, unknown[]]>([
      [
        'the general feedback of the problem',
        { scope: FeedbackScope.PROBLEM, recipientId: null },
        ['problem-1'],
      ],
      [
        'the session feedback of the student',
        { scope: FeedbackScope.SESSION, sessionId: 'session-1' },
        ['session-1', 'student-1'],
      ],
      [
        'the student feedback without session',
        { sessionId: undefined },
        ['problem-1', 'student-1', null],
      ],
      [
        'the student feedback of a session',
        { sessionId: 'session-1' },
        ['problem-1', 'student-1', 'session-1'],
      ],
    ])('locks %s', async (_case, overrides, params) => {
      await resolveFeedbackInsertConflict(dataSource, incoming(overrides));

      expect((managerQuery.mock.calls[0] as unknown[])[1]).toEqual(params);
    });

    it('inserts the feedback and returns the persisted entity', async () => {
      const saved = await resolveFeedbackInsertConflict(dataSource, incoming());

      expect(saved).toMatchObject({ id: 'feedback-1', score: 8.5 });
    });

    it('fails when the retried insert returns no row', async () => {
      managerQuery.mockReset();
      managerQuery.mockResolvedValue([]);

      await expect(resolveFeedbackInsertConflict(dataSource, incoming())).rejects.toThrow(
        'Failed to insert feedback.',
      );
    });
  });

  describe('when another request already stored the feedback', () => {
    beforeEach(() => {
      managerQuery.mockResolvedValueOnce([row]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    });

    it('updates the stored feedback with the incoming content', async () => {
      const saved = await resolveFeedbackInsertConflict(dataSource, incoming());

      expect(saved).toMatchObject({ id: 'feedback-1', text: 'Texto concorrente', score: 9 });
    });

    it('records a revision before updating the feedback', async () => {
      await resolveFeedbackInsertConflict(dataSource, incoming());

      expect(managerQuery.mock.calls.map(([sql]) => String(sql).trim().split(/\s+/)[0])).toEqual([
        'SELECT',
        'INSERT',
        'UPDATE',
      ]);
    });
  });
});
