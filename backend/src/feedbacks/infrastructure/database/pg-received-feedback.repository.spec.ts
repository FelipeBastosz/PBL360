import { readReceivedFeedbackGrades } from './received-feedback-grades.reads';
import { readReceivedGradeChanges } from './received-grade-changes.reads';
import { PgReceivedFeedbackRepository } from './pg-received-feedback.repository';

import { stub } from '@/shared/testing/stub';
jest.mock('./received-feedback-grades.reads', () => ({
  readReceivedFeedbackGrades: jest.fn(),
}));
jest.mock('./received-grade-changes.reads', () => ({
  readReceivedGradeChanges: jest.fn(),
}));

describe('PgReceivedFeedbackRepository', () => {
  const gradeResult = {
    released: true,
    finalScore: 8.5,
    sessions: new Map([['session-1', 9]]),
    components: new Map(),
  };

  const changedAt = new Date('2026-01-03T10:00:00Z');

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(readReceivedGradeChanges).mockResolvedValue(new Map());
  });

  it('returns null when no submitted session feedback or evaluation exists', async () => {
    const managerQuery = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    const repository = new PgReceivedFeedbackRepository(stub({ transaction }));

    await expect(repository.readSession('session-1', 'student-1')).resolves.toBeNull();
    expect(managerQuery).toHaveBeenCalledTimes(2);
    expect(readReceivedFeedbackGrades).not.toHaveBeenCalled();
  });

  it('returns grade-only session feedback without recording views when evaluation has no text', async () => {
    const createdAt = new Date('2026-01-01T10:00:00Z');
    const evaluation = {
      sessionId: 'session-1',
      authorId: 'teacher-1',
      authorName: 'Docente',
      createdAt,
      problemId: 'problem-1',
      roomId: 'room-1',
    };
    const managerQuery = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([evaluation]);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    jest.mocked(readReceivedFeedbackGrades).mockResolvedValue(gradeResult);
    const repository = new PgReceivedFeedbackRepository(stub({ transaction }));

    await expect(repository.readSession('session-1', 'student-1')).resolves.toEqual({
      id: null,
      author: { id: 'teacher-1', name: 'Docente' },
      text: null,
      createdAt,
      editedAt: null,
      isNew: false,
      score: 9,
      gradeChange: null,
    });
    expect(managerQuery).toHaveBeenCalledTimes(2);
    expect(readReceivedFeedbackGrades).toHaveBeenCalledWith(
      expect.anything(),
      'room-1',
      'problem-1',
      'student-1',
    );
  });

  it('returns submitted session feedback and records its first view', async () => {
    const createdAt = new Date('2026-01-01T10:00:00Z');
    const row = {
      id: 'feedback-1',
      authorId: 'teacher-1',
      authorName: 'Docente',
      text: 'Bom trabalho',
      createdAt,
      editedAt: null,
      scope: 'SESSAO' as const,
      sessionId: 'session-1',
      problemId: 'problem-1',
      roomId: 'room-1',
      score: '7',
    };
    const managerQuery = jest
      .fn()
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([{ id: 'feedback-1' }])
      .mockResolvedValueOnce([]);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    jest.mocked(readReceivedFeedbackGrades).mockResolvedValue(gradeResult);
    const repository = new PgReceivedFeedbackRepository(stub({ transaction }));

    await expect(repository.readSession('session-1', 'student-1')).resolves.toEqual({
      id: 'feedback-1',
      author: { id: 'teacher-1', name: 'Docente' },
      text: 'Bom trabalho',
      createdAt,
      editedAt: null,
      isNew: true,
      score: 9,
      gradeChange: null,
    });
    expect(readReceivedFeedbackGrades).toHaveBeenCalledWith(
      expect.anything(),
      'room-1',
      'problem-1',
      'student-1',
    );
    expect(managerQuery).toHaveBeenCalledTimes(3);
    expect(managerQuery).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i),
      [['feedback-1'], 'student-1'],
    );
  });

  it('reads problem feedback and records views only for visible feedbacks', async () => {
    const createdAt = new Date('2026-01-02T10:00:00Z');
    const rows = [
      {
        id: 'general',
        authorId: 'teacher-1',
        authorName: 'Docente',
        text: 'Geral',
        createdAt,
        editedAt: null,
        scope: 'PROBLEMA' as const,
        sessionId: null,
        problemId: 'problem-1',
        roomId: 'room-1',
        score: null,
      },
      {
        id: 'session-feedback',
        authorId: 'teacher-1',
        authorName: 'Docente',
        text: 'Sessão',
        createdAt,
        editedAt: null,
        scope: 'SESSAO' as const,
        sessionId: 'session-1',
        problemId: 'problem-1',
        roomId: 'room-1',
        score: null,
      },
    ];
    const sessions = [{ sessionId: 'session-1', label: 'Sessão 1', date: '2026-01-01' }];
    const managerQuery = jest
      .fn()
      .mockResolvedValueOnce(sessions)
      .mockResolvedValueOnce(rows)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'general' }, { id: 'session-feedback' }])
      .mockResolvedValueOnce([]);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    jest.mocked(readReceivedFeedbackGrades).mockResolvedValue(gradeResult);
    const repository = new PgReceivedFeedbackRepository(stub({ transaction }));

    await expect(repository.readProblem('problem-1', 'student-1', 'room-1')).resolves.toMatchObject(
      {
        finalScore: 8.5,
        general: { id: 'general', score: 8.5, isNew: true },
        sessions: [
          { sessionId: 'session-1', feedback: { id: 'session-feedback', score: 9, isNew: true } },
        ],
      },
    );
    expect(managerQuery).toHaveBeenCalledTimes(5);
    expect(managerQuery).toHaveBeenNthCalledWith(
      4,
      expect.stringMatching(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i),
      [['general', 'session-feedback'], 'student-1'],
    );
    expect(readReceivedFeedbackGrades).toHaveBeenCalledWith(
      expect.anything(),
      'room-1',
      'problem-1',
      'student-1',
    );
  });

  it('skips persistence when the problem has no feedback views to record', async () => {
    const managerQuery = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    jest.mocked(readReceivedFeedbackGrades).mockResolvedValue({
      released: false,
      finalScore: null,
      sessions: new Map(),
      components: new Map(),
    });
    const repository = new PgReceivedFeedbackRepository(stub({ transaction }));

    await expect(repository.readProblem('problem-1', 'student-1', 'room-1')).resolves.toEqual({
      finalScore: null,
      general: null,
      sessions: [],
    });
    expect(managerQuery).toHaveBeenCalledTimes(3);
  });

  it('skips view persistence for grade-only session cards in readProblem', async () => {
    const createdAt = new Date('2026-01-02T10:00:00Z');
    const sessions = [{ sessionId: 'session-1', label: 'Sessão 1', date: '2026-01-01' }];
    const evaluations = [
      {
        sessionId: 'session-1',
        authorId: 'teacher-1',
        authorName: 'Docente',
        createdAt,
        problemId: 'problem-1',
        roomId: 'room-1',
      },
    ];
    const managerQuery = jest
      .fn()
      .mockResolvedValueOnce(sessions)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(evaluations);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    jest.mocked(readReceivedFeedbackGrades).mockResolvedValue(gradeResult);
    const repository = new PgReceivedFeedbackRepository(stub({ transaction }));

    await expect(repository.readProblem('problem-1', 'student-1', 'room-1')).resolves.toMatchObject(
      {
        finalScore: 8.5,
        general: null,
        sessions: [
          {
            sessionId: 'session-1',
            feedback: {
              id: null,
              text: null,
              score: 9,
              isNew: false,
            },
          },
        ],
      },
    );
    expect(managerQuery).toHaveBeenCalledTimes(3);
  });

  it('attaches the latest grade change to a visible session grade', async () => {
    const row = {
      id: 'feedback-1',
      authorId: 'teacher-1',
      authorName: 'Docente',
      text: 'Bom trabalho',
      createdAt: changedAt,
      editedAt: null,
      scope: 'SESSAO' as const,
      sessionId: 'session-1',
      problemId: 'problem-1',
      roomId: 'room-1',
      score: '7',
    };
    const managerQuery = jest
      .fn()
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    jest.mocked(readReceivedFeedbackGrades).mockResolvedValue(gradeResult);
    jest
      .mocked(readReceivedGradeChanges)
      .mockResolvedValue(new Map([['session-1', { justification: 'Revisão.', changedAt }]]));
    const repository = new PgReceivedFeedbackRepository({ transaction } as never);

    await expect(repository.readSession('session-1', 'student-1')).resolves.toMatchObject({
      gradeChange: { justification: 'Revisão.', changedAt },
    });
    expect(readReceivedGradeChanges).toHaveBeenCalledWith(
      expect.anything(),
      'problem-1',
      'student-1',
    );
  });

  it('hides a grade change while the session grade is not released', async () => {
    const sessions = [{ sessionId: 'session-1', label: 'Sessão 1', date: '2026-01-01' }];
    const managerQuery = jest.fn().mockResolvedValueOnce(sessions).mockResolvedValueOnce([]);
    const transaction = jest.fn((work: (manager: { query: jest.Mock }) => unknown) =>
      work({ query: managerQuery }),
    );
    jest.mocked(readReceivedFeedbackGrades).mockResolvedValue({
      released: false,
      finalScore: null,
      sessions: new Map(),
      components: new Map(),
    });
    jest
      .mocked(readReceivedGradeChanges)
      .mockResolvedValue(new Map([['session-1', { justification: 'Revisão.', changedAt }]]));
    const repository = new PgReceivedFeedbackRepository({ transaction } as never);

    const result = await repository.readProblem('problem-1', 'student-1', 'room-1');

    expect(result.sessions[0]?.gradeChange).toBeNull();
  });
});
