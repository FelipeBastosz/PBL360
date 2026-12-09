import { EvaluationStatus } from '@/evaluations/domain/enums/evaluation-status.enum';
import { readEvaluationSummaries } from '@/evaluations/infrastructure/database/evaluation-summary.reads';
import { dataSourceOf, routedManager, type SqlRoute } from '@/shared/testing/sql-router';
import { PgSessionReportRepository } from './pg-session-report.repository';
import {
  FIND_ROOM_STUDENTS_QUERY,
  FIND_SESSION_ATTENDANCES_QUERY,
  FIND_SESSION_EVALUATIONS_QUERY,
  FIND_SESSION_FEEDBACKS_QUERY,
  FIND_SESSION_HEADER_QUERY,
  FIND_SESSION_OBSERVATION_TAGS_QUERY,
  FIND_SESSION_ROLES_QUERY,
} from './session-report.queries';

jest.mock('@/evaluations/infrastructure/database/evaluation-summary.reads', () => ({
  readEvaluationSummaries: jest.fn(),
}));

const HEADER_ROW = {
  sessionId: 'sess-1',
  sessionTitle: 'Abertura',
  sessionOrderIndex: 1,
  sessionDate: '2026-10-14',
  problemId: 'prob-1',
  problemTitle: 'Dor torácica',
  problemOrderIndex: 1,
  roomId: 'room-1',
  roomName: 'Turma A',
  courseCode: 'MED01',
  semester: '2026.2',
};

const FULL_ROUTES: SqlRoute[] = [
  [FIND_SESSION_HEADER_QUERY, [HEADER_ROW]],
  [
    FIND_ROOM_STUDENTS_QUERY,
    [
      { studentId: 'stud-1', name: 'Ana Souza', matricula: '2026001' },
      { studentId: 'stud-2', name: 'Bruno Lima', matricula: '2026002' },
    ],
  ],
  [
    FIND_SESSION_ATTENDANCES_QUERY,
    [
      { studentId: 'stud-1', status: 'PRESENT' },
      { studentId: 'stud-2', status: 'LATE' },
    ],
  ],
  [FIND_SESSION_ROLES_QUERY, [{ studentId: 'stud-1', role: 'COORDINATOR', roleScore: '9.00' }]],
  [
    FIND_SESSION_OBSERVATION_TAGS_QUERY,
    [{ studentId: 'stud-1', tags: ['Pontual', 'Participativo'] }],
  ],
  [
    FIND_SESSION_EVALUATIONS_QUERY,
    [
      {
        id: 'eval-1',
        studentId: 'stud-1',
        status: EvaluationStatus.SUBMITTED,
        appliedBonus: '9.00',
      },
      { id: 'eval-2', studentId: 'stud-2', status: EvaluationStatus.DRAFT, appliedBonus: null },
    ],
  ],
  [
    FIND_SESSION_FEEDBACKS_QUERY,
    [
      {
        id: 'fb-1',
        recipientId: 'stud-1',
        text: 'Excelente participação.',
        authorName: 'Prof. Carlos',
      },
      {
        id: 'fb-gen',
        recipientId: null,
        text: 'Feedback geral da sessão.',
        authorName: 'Prof. Carlos',
      },
    ],
  ],
];

describe('PgSessionReportRepository', () => {
  const reportFor = async (routes: SqlRoute[]) => {
    const manager = routedManager(routes);
    const data = await new PgSessionReportRepository(dataSourceOf(manager)).getSessionReportData(
      'sess-1',
      'room-1',
    );
    return { data, manager };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(readEvaluationSummaries).mockResolvedValue([]);
  });

  describe('with a complete session', () => {
    it('maps the room, problem and session header', async () => {
      const { data } = await reportFor(FULL_ROUTES);

      expect([data.room.name, data.problem.title, data.session.title]).toEqual([
        'Turma A',
        'Dor torácica',
        'Abertura',
      ]);
    });

    it('reads the evaluation summaries of the session inside the transaction', async () => {
      const { manager } = await reportFor(FULL_ROUTES);

      expect(readEvaluationSummaries).toHaveBeenCalledWith(expect.objectContaining(manager), {
        roomId: 'room-1',
        sessionId: 'sess-1',
        problemId: '',
      });
    });

    it('extracts the general feedback from the feedback without recipient', async () => {
      const { data } = await reportFor(FULL_ROUTES);

      expect(data.generalFeedback).toEqual({
        text: 'Feedback geral da sessão.',
        authorName: 'Prof. Carlos',
      });
    });

    it('maps every room student', async () => {
      const { data } = await reportFor(FULL_ROUTES);

      expect(data.students.map((student) => student.name)).toEqual(['Ana Souza', 'Bruno Lima']);
    });

    it('maps the attendance, role, tags, evaluation and feedback of a fully evaluated student', async () => {
      const { data } = await reportFor(FULL_ROUTES);

      expect(data.students[0]).toMatchObject({
        name: 'Ana Souza',
        matricula: '2026001',
        attendanceStatus: 'PRESENT',
        role: 'COORDINATOR',
        roleScore: 9,
        tags: ['Pontual', 'Participativo'],
        evaluationStatus: EvaluationStatus.SUBMITTED,
        appliedBonus: 9,
        feedback: { text: 'Excelente participação.', authorName: 'Prof. Carlos' },
      });
    });

    it('maps a late student without role, tags or feedback', async () => {
      const { data } = await reportFor(FULL_ROUTES);

      expect(data.students[1]).toMatchObject({
        name: 'Bruno Lima',
        attendanceStatus: 'LATE',
        role: null,
        roleScore: null,
        tags: [],
        evaluationStatus: EvaluationStatus.DRAFT,
        feedback: null,
      });
    });
  });

  describe('when the room has no students', () => {
    it('returns the header with empty students and no general feedback', async () => {
      const { data } = await reportFor([[FIND_SESSION_HEADER_QUERY, [HEADER_ROW]]]);

      expect({
        room: data.room.name,
        problem: data.problem.title,
        session: data.session.title,
        students: data.students,
        generalFeedback: data.generalFeedback,
      }).toEqual({
        room: 'Turma A',
        problem: 'Dor torácica',
        session: 'Abertura',
        students: [],
        generalFeedback: null,
      });
    });
  });
});
