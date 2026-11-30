import { toReceivedProblem, type ReceivedFeedbackRow } from './received-feedback-row.mapper';
import type { ReceivedFeedbackGrades } from './received-feedback-grades.reads';

describe('Received feedback grade mapping', () => {
  const base: ReceivedFeedbackRow = {
    id: 'individual',
    authorId: 'tutor',
    authorName: 'Professor',
    text: 'Texto',
    createdAt: new Date(),
    editedAt: null,
    scope: 'ALUNO',
    sessionId: null,
    roomId: 'room',
    problemId: 'problem',
    score: '9.50',
  };
  const rows: ReceivedFeedbackRow[] = [
    base,
    { ...base, id: 'general', scope: 'PROBLEMA', score: '10' },
    { ...base, id: 'session-feedback', scope: 'SESSAO', sessionId: 'session', score: '10' },
  ];
  const sessions = [{ sessionId: 'session', label: 'Sessão', date: '2026-10-01' }];
  const grades: ReceivedFeedbackGrades = {
    released: true,
    finalScore: 7.5,
    sessions: new Map([['session', 8.5]]),
  };

  it('hides every grade when the tutor has not submitted an evaluation', () => {
    const result = toReceivedProblem(rows, sessions, new Set(), {
      released: false,
      finalScore: null,
      sessions: new Map(),
    });
    expect(result.finalScore).toBeNull();
    expect(result.general?.score).toBeNull();
    expect(result.sessions[0]?.feedback?.score).toBeNull();
  });

  it('associates the final grade with general feedback and the calculated grade with session feedback', () => {
    const result = toReceivedProblem(rows, sessions, new Set(['general']), grades);
    expect(result.finalScore).toBe(7.5);
    expect(result.general).toMatchObject({ score: 7.5, isNew: true });
    expect(result.sessions[0]?.feedback?.score).toBe(8.5);
  });

  it('preserves zero without replacing it with null', () => {
    const result = toReceivedProblem([rows[1]!, rows[2]!], sessions, new Set(), {
      released: true,
      finalScore: 0,
      sessions: new Map([['session', 0]]),
    });
    expect(result.finalScore).toBe(0);
    expect(result.general?.score).toBe(0);
    expect(result.sessions[0]?.feedback?.score).toBe(0);
  });

  it('does not borrow a grade from another session or invent missing feedbacks', () => {
    const result = toReceivedProblem([rows[2]!], sessions, new Set(), {
      ...grades,
      sessions: new Map([['other-session', 10]]),
    });
    expect(result.general).toBeNull();
    expect(result.sessions[0]?.feedback?.score).toBeNull();
  });

  it('keeps the latest grade change only on sessions whose grade is visible', () => {
    const changedAt = new Date('2026-10-02T20:30:00.000Z');
    const change = { justification: 'Revisão da participação.', changedAt };
    const twoSessions = [...sessions, { sessionId: 'hidden', label: 'S2', date: '2026-10-02' }];
    const result = toReceivedProblem(
      rows,
      twoSessions,
      new Set(),
      grades,
      [],
      new Map([
        ['session', change],
        ['hidden', change],
      ]),
    );
    expect(result.sessions[0]?.gradeChange).toEqual(change);
    expect(result.sessions[1]?.gradeChange).toBeNull();
  });

  it('returns grade-only session entry with null text when submitted evaluation has no textual feedback', () => {
    const submittedAt = new Date('2026-10-02T12:00:00Z');
    const result = toReceivedProblem([], sessions, new Set(), grades, [
      {
        sessionId: 'session',
        authorId: 'tutor-1',
        authorName: 'Prof. Silva',
        createdAt: submittedAt,
        problemId: 'problem',
        roomId: 'room',
      },
    ]);

    expect(result.sessions[0]?.feedback).toEqual({
      id: null,
      author: { id: 'tutor-1', name: 'Prof. Silva' },
      text: null,
      createdAt: submittedAt,
      editedAt: null,
      isNew: false,
      score: 8.5,
    });
  });

  it('preserves score zero and omits grade-only entry when session grade is not released', () => {
    const submittedAt = new Date('2026-10-02T12:00:00Z');
    const evaluation = {
      sessionId: 'session',
      authorId: 'tutor-1',
      authorName: 'Prof. Silva',
      createdAt: submittedAt,
      problemId: 'problem',
      roomId: 'room',
    };

    const withZero = toReceivedProblem(
      [],
      sessions,
      new Set(),
      { released: true, finalScore: 0, sessions: new Map([['session', 0]]) },
      [evaluation],
    );
    expect(withZero.sessions[0]?.feedback).toMatchObject({ id: null, text: null, score: 0 });

    const unreleased = toReceivedProblem(
      [],
      sessions,
      new Set(),
      { released: false, finalScore: null, sessions: new Map() },
      [evaluation],
    );
    expect(unreleased.sessions[0]?.feedback).toBeNull();
  });
});
