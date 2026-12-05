import { getMetadataArgsStorage } from 'typeorm';
import { PerformanceTable } from '@/performance-tables/domain/entities/performance-table.entity';
import { Problem } from '@/problems/domain/entities/problem.entity';
import { User } from '@/users/domain/entities/user.entity';
import { InvalidSessionError } from '../errors/invalid-session.error';
import { Session } from './session.entity';

describe('Session Entity', () => {
  it('resolves its TypeORM relation targets', () => {
    const relations = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === Session)
      .map(({ propertyName, type }) => [propertyName, (type as () => unknown)()] as const);

    expect(relations).toEqual([
      ['problem', Problem],
      ['performanceTable', PerformanceTable],
      ['releaser', User],
    ]);
  });

  describe('session data', () => {
    const createdSession = () =>
      Session.create({
        problemId: 'prob-1',
        createdBy: 'tutor-1',
        title: '  Abertura  ',
        description: '  Descrição inicial  ',
        date: '2026-10-07',
      });

    it('creates a scheduled session with trimmed text', () => {
      expect(createdSession()).toMatchObject({
        title: 'Abertura',
        description: 'Descrição inicial',
        createdBy: 'tutor-1',
        performanceTableId: '',
        orderIndex: 1,
        status: 'agendada',
      });
    });

    it('updates the session turning a blank description into null', () => {
      const session = createdSession();

      session.update('  Revisão  ', '   ', '2026-10-08');

      expect(session).toMatchObject({
        title: 'Revisão',
        description: null,
        date: '2026-10-08',
      });
    });
  });

  describe('evaluation releases', () => {
    const now = new Date('2026-10-07T12:00:00Z');
    const tomorrow = new Date('2026-10-08T12:00:00Z');
    const yesterday = new Date('2026-10-06T12:00:00Z');
    const newSession = () =>
      Session.create({
        problemId: 'prob-1',
        title: 'Abertura',
        description: null,
        date: '2026-10-07',
      });

    it('starts with both evaluations closed', () => {
      const session = newSession();

      expect(session.selfEvalReleased).toBe(false);
      expect(session.peerEvalReleased).toBe(false);
      expect(session.isReleaseOpen('self', now)).toBe(false);
    });

    it('releases only the self evaluation with its deadline recording who released it', () => {
      const session = newSession();

      session.changeRelease('self', { released: true, deadline: tomorrow }, 'tutor-2', now);

      expect(session).toMatchObject({
        selfEvalReleased: true,
        selfEvalDeadline: tomorrow,
        peerEvalReleased: false,
        releasedAt: now,
        releasedBy: 'tutor-2',
      });
    });

    it('releases the peer evaluation with a deadline', () => {
      const session = newSession();

      session.changeRelease('peer', { released: true, deadline: tomorrow }, 'tutor-1', now);

      expect(session.peerEvalDeadline).toBe(tomorrow);
    });

    it('clears the peer deadline when released again without one', () => {
      const session = newSession();
      session.changeRelease('peer', { released: true, deadline: tomorrow }, 'tutor-1', now);

      session.changeRelease('peer', { released: true, deadline: null }, 'tutor-1', now);

      expect(session.peerEvalDeadline).toBeNull();
      expect(session.releasedBy).toBe('tutor-1');
    });

    it('rejects a deadline in the past', () => {
      const session = newSession();

      expect(() =>
        session.changeRelease('peer', { released: true, deadline: yesterday }, 'tutor-1', now),
      ).toThrow(InvalidSessionError);
      expect(session.peerEvalReleased).toBe(false);
    });

    describe('when only self evaluation is released until tomorrow', () => {
      const releasedSession = () => {
        const session = newSession();
        session.changeRelease('self', { released: true, deadline: tomorrow }, 'tutor-1', now);
        return session;
      };

      it('is open before the deadline', () => {
        expect(releasedSession().isReleaseOpen('self', now)).toBe(true);
      });

      it('is closed once the deadline is reached', () => {
        expect(releasedSession().isReleaseOpen('self', tomorrow)).toBe(false);
      });

      it('keeps the unreleased peer evaluation closed', () => {
        expect(releasedSession().isReleaseOpen('peer', now)).toBe(false);
      });
    });

    it('closes submissions when released is turned off', () => {
      const session = newSession();
      session.changeRelease('self', { released: true, deadline: null }, 'tutor-1', now);

      session.changeRelease('self', { released: false, deadline: null }, 'tutor-1', now);

      expect(session.isReleaseOpen('self', now)).toBe(false);
    });

    it('rejects a deadline equal to the current time', () => {
      const session = newSession();

      expect(() =>
        session.changeRelease('self', { released: true, deadline: now }, 'tutor-1', now),
      ).toThrow(InvalidSessionError);
    });

    it('opens a released evaluation with no deadline', () => {
      const session = newSession();
      session.changeRelease('peer', { released: true, deadline: null }, 'tutor-1', now);

      expect(session.isReleaseOpen('peer', now)).toBe(true);
    });

    it('uses the current time when release methods omit the optional timestamp', () => {
      const session = newSession();

      session.changeRelease('self', { released: true, deadline: null }, 'tutor-1');

      expect(session.releasedAt).toBeInstanceOf(Date);
      expect(session.isReleaseOpen('self')).toBe(true);
    });
  });
});
