import type { DataSource } from 'typeorm';
import { PgEvaluationRepository } from './pg-evaluation.repository';
import type {
  EvaluationWrite,
  PeerEvaluationWrite,
  SelfAssessmentWrite,
} from '../../domain/repositories/evaluation.repository';

jest.mock('./peer-evaluation.reads', () => ({
  getPeerEvaluation: jest.fn(),
  isStudentParticipating: jest.fn(),
  listSessionPeers: jest.fn(),
}));
jest.mock('./peer-evaluation.persistence', () => ({ recordPeerEvaluation: jest.fn() }));
jest.mock('./evaluation-summary.reads', () => ({ readEvaluationSummaries: jest.fn() }));
jest.mock('./session-evaluation-config.persistence', () => ({
  readProblemConfig: jest.fn(),
  readFormula: jest.fn(),
}));
jest.mock('./evaluation.reads', () => ({ readEvaluationDetail: jest.fn() }));
jest.mock('./evaluation.persistence', () => ({ recordEvaluation: jest.fn() }));
jest.mock('./self-assessment.reads', () => ({
  getStudentEvaluationSummary: jest.fn(),
  readSelfAssessmentDetail: jest.fn(),
}));
jest.mock('./self-assessment.persistence', () => ({ recordSelfAssessment: jest.fn() }));

const peerReads =
  jest.requireMock<
    Record<'getPeerEvaluation' | 'isStudentParticipating' | 'listSessionPeers', jest.Mock>
  >('./peer-evaluation.reads');
const peerPersistence = jest.requireMock<Record<'recordPeerEvaluation', jest.Mock>>(
  './peer-evaluation.persistence',
);
const summaryReads = jest.requireMock<Record<'readEvaluationSummaries', jest.Mock>>(
  './evaluation-summary.reads',
);
const configPersistence = jest.requireMock<Record<'readProblemConfig' | 'readFormula', jest.Mock>>(
  './session-evaluation-config.persistence',
);
const evaluationReads =
  jest.requireMock<Record<'readEvaluationDetail', jest.Mock>>('./evaluation.reads');
const evaluationPersistence = jest.requireMock<Record<'recordEvaluation', jest.Mock>>(
  './evaluation.persistence',
);
const selfReads =
  jest.requireMock<Record<'getStudentEvaluationSummary' | 'readSelfAssessmentDetail', jest.Mock>>(
    './self-assessment.reads',
  );
const selfPersistence = jest.requireMock<Record<'recordSelfAssessment', jest.Mock>>(
  './self-assessment.persistence',
);

const context = { roomId: 'room-1', problemId: 'problem-1', sessionId: 'session-1' };
const evaluationInput: EvaluationWrite = {
  context,
  authorId: 'teacher-1',
  studentId: 'student-1',
  items: [],
  submit: false,
};
const peerInput: PeerEvaluationWrite = {
  sessionId: 'session-1',
  problemId: 'problem-1',
  evaluatorId: 'teacher-1',
  peerId: 'student-1',
  items: [],
  submit: false,
};
const selfInput: SelfAssessmentWrite = {
  context,
  studentId: 'student-1',
  items: [],
  submit: false,
};

const manager = { query: jest.fn() };
const transaction = jest.fn((...args: unknown[]) => {
  const callback = args.at(-1) as (value: typeof manager) => unknown;
  return callback(manager);
});
const query: jest.MockedFunction<DataSource['query']> = jest.fn();
const repository = new PgEvaluationRepository({
  transaction,
  query,
  manager,
} as unknown as DataSource);

interface DelegationCase {
  method: string;
  helper: jest.Mock;
  call: () => Promise<unknown>;
  args: unknown[];
  transactions: unknown[][];
}

const delegationCases: DelegationCase[] = [
  {
    method: 'getProblemCriteria',
    helper: configPersistence.readProblemConfig,
    call: () => repository.getProblemCriteria('problem-1'),
    args: ['problem-1'],
    transactions: [['REPEATABLE READ', expect.any(Function)]],
  },
  {
    method: 'list',
    helper: summaryReads.readEvaluationSummaries,
    call: () => repository.list(context),
    args: [context],
    transactions: [['REPEATABLE READ', expect.any(Function)]],
  },
  {
    method: 'get',
    helper: evaluationReads.readEvaluationDetail,
    call: () => repository.get(context, 'student-1'),
    args: [context, 'student-1'],
    transactions: [['REPEATABLE READ', expect.any(Function)]],
  },
  {
    method: 'recordEvaluation',
    helper: evaluationPersistence.recordEvaluation,
    call: () => repository.recordEvaluation(evaluationInput),
    args: [evaluationInput],
    transactions: [[expect.any(Function)]],
  },
  {
    method: 'isStudentParticipating',
    helper: peerReads.isStudentParticipating,
    call: () => repository.isStudentParticipating('session-1', 'student-1'),
    args: ['session-1', 'student-1'],
    transactions: [],
  },
  {
    method: 'getSessionFormula',
    helper: configPersistence.readFormula,
    call: () => repository.getSessionFormula('session-1'),
    args: ['session-1'],
    transactions: [],
  },
  {
    method: 'listSessionPeers',
    helper: peerReads.listSessionPeers,
    call: () => repository.listSessionPeers('session-1', 'teacher-1'),
    args: ['session-1', 'teacher-1'],
    transactions: [],
  },
  {
    method: 'getPeerEvaluation',
    helper: peerReads.getPeerEvaluation,
    call: () => repository.getPeerEvaluation(context, 'teacher-1', 'student-1'),
    args: [context, 'teacher-1', 'student-1'],
    transactions: [['REPEATABLE READ', expect.any(Function)]],
  },
  {
    method: 'recordPeerEvaluation',
    helper: peerPersistence.recordPeerEvaluation,
    call: () => repository.recordPeerEvaluation(peerInput),
    args: [peerInput],
    transactions: [],
  },
  {
    method: 'getSelfAssessment',
    helper: selfReads.readSelfAssessmentDetail,
    call: () => repository.getSelfAssessment(context, 'student-1'),
    args: [context, 'student-1'],
    transactions: [['REPEATABLE READ', expect.any(Function)]],
  },
  {
    method: 'getStudentEvaluationSummary',
    helper: selfReads.getStudentEvaluationSummary,
    call: () => repository.getStudentEvaluationSummary(context, 'student-1'),
    args: ['session-1', 'student-1'],
    transactions: [],
  },
  {
    method: 'recordSelfAssessment',
    helper: selfPersistence.recordSelfAssessment,
    call: () => repository.recordSelfAssessment(selfInput),
    args: [selfInput],
    transactions: [],
  },
];

describe('PgEvaluationRepository', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('delegation to query helpers', () => {
    it.each(delegationCases)('$method returns the helper result', async ({ helper, call }) => {
      const sentinel = { from: 'helper' };
      helper.mockResolvedValue(sentinel);

      await expect(call()).resolves.toBe(sentinel);
    });

    it.each(delegationCases)(
      '$method passes the manager with its arguments to the helper',
      async ({ helper, call, args }) => {
        helper.mockResolvedValue(null);

        await call();

        expect(helper.mock.calls).toEqual([[manager, ...args]]);
      },
    );

    it.each(delegationCases)(
      '$method opens the expected transactions',
      async ({ helper, call, transactions }) => {
        helper.mockResolvedValue(null);

        await call();

        expect(transaction.mock.calls).toEqual(transactions);
      },
    );
  });

  describe('isEnrolled', () => {
    it.each([
      { rows: [{ exists: true }], expected: true },
      { rows: [], expected: false },
    ])('resolves $expected when enrollment rows are $rows', async ({ rows, expected }) => {
      query.mockResolvedValueOnce(rows);

      await expect(repository.isEnrolled('room-1', 'student-1')).resolves.toBe(expected);
    });

    it('queries enrollment by room id plus student id', async () => {
      query.mockResolvedValueOnce([]);

      await repository.isEnrolled('room-1', 'student-1');

      expect(query.mock.calls.map(([, params]) => params)).toEqual([['room-1', 'student-1']]);
    });
  });

  describe('hasActivePoker', () => {
    it.each([
      { rows: [{ exists: true }], expected: true },
      { rows: [{ exists: false }], expected: false },
      { rows: [], expected: false },
    ])('resolves $expected when poker rows are $rows', async ({ rows, expected }) => {
      query.mockResolvedValueOnce(rows);

      await expect(repository.hasActivePoker('session-1')).resolves.toBe(expected);
    });

    it('queries open poker by session id', async () => {
      query.mockResolvedValueOnce([]);

      await repository.hasActivePoker('session-1');

      expect(query.mock.calls.map(([, params]) => params)).toEqual([['session-1']]);
    });
  });

  describe('isRollCallRecorded', () => {
    it.each([
      { rows: [{ recorded: true }], expected: true },
      { rows: [], expected: false },
    ])('resolves $expected when roll-call rows are $rows', async ({ rows, expected }) => {
      query.mockResolvedValueOnce(rows);

      await expect(repository.isRollCallRecorded('session-1')).resolves.toBe(expected);
    });

    it('runs a single roll-call query by session id', async () => {
      query.mockResolvedValueOnce([{ recorded: true }]);

      await repository.isRollCallRecorded('session-1');

      expect(query.mock.calls.map(([, params]) => params)).toEqual([['session-1']]);
    });
  });
});
