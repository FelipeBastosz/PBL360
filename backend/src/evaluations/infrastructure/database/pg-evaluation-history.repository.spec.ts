import type { DataSource, EntityManager } from 'typeorm';
import { PgEvaluationHistoryRepository } from './pg-evaluation-history.repository';
import {
  EvaluationAdjustmentSituation,
  EvaluationHistoryOrigin,
} from '../../domain/entities/evaluation-history.entity';

type Rows = Array<Record<string, unknown>>;

interface HistoryResponses {
  students: Rows;
  sessionConfig: Rows;
  table: Rows;
  criteria: Rows;
  formula: Rows;
  selfEvaluations: Rows;
  selfAdjustments: Rows;
  peerAdjustments: Rows;
  peerEvaluations: Rows;
  tutorScores: Rows;
  timing: Rows;
  pokerRounds: Rows;
}

const sessionId = 'session-123';
const studentId = 'student-1';

const defaultTable = [{ id: 'table-1', name: 'Barema PBL' }];
const twoCriteria = [
  { id: 'crit-1', name: 'Critério 1', weight: 6, orderIndex: 1 },
  { id: 'crit-2', name: 'Critério 2', weight: 4, orderIndex: 2 },
];
const singleCriterion = [{ id: 'crit-1', name: 'Critério 1', weight: 1, orderIndex: 1 }];
const formula70x30 = [
  { type: 'CRITERIOS', weight: 70 },
  { type: 'PAPEL', weight: 30 },
];
const threeStudents = [
  { alunoId: 'student-1', nome: 'Ana Beatriz Souza', matricula: '20240001' },
  { alunoId: 'student-2', nome: 'João Silva', matricula: '20240002' },
  { alunoId: 'student-3', nome: 'Carlos', matricula: null },
];
const anaOnly = [{ alunoId: 'student-1', nome: 'Ana Beatriz Souza', matricula: '20240001' }];

const historyResponses = (overrides: Partial<HistoryResponses>): Rows[] => {
  const responses: HistoryResponses = {
    students: [],
    sessionConfig: [],
    table: defaultTable,
    criteria: twoCriteria,
    formula: formula70x30,
    selfEvaluations: [],
    selfAdjustments: [],
    peerAdjustments: [],
    peerEvaluations: [],
    tutorScores: [],
    timing: [],
    pokerRounds: [],
    ...overrides,
  };
  return [
    responses.students,
    responses.sessionConfig,
    responses.table,
    responses.criteria,
    responses.formula,
    responses.selfEvaluations,
    responses.selfAdjustments,
    responses.peerAdjustments,
    responses.peerEvaluations,
    responses.tutorScores,
    responses.timing,
    responses.pokerRounds,
  ];
};

const historyParams = [
  [sessionId],
  [sessionId],
  [sessionId],
  ['table-1'],
  [sessionId],
  [sessionId],
  [sessionId],
  [sessionId],
  [sessionId],
  [sessionId],
  [sessionId],
  [sessionId],
];

const openPeerWindowTiming = (peerEvalDeadline: Date | null) => [
  { selfEvalReleased: false, selfEvalDeadline: null, peerEvalReleased: true, peerEvalDeadline },
];

describe('PgEvaluationHistoryRepository', () => {
  let repository: PgEvaluationHistoryRepository;
  const manager: jest.Mocked<Pick<EntityManager, 'query'>> = { query: jest.fn() };

  const queueRows = (responses: Rows[]) =>
    responses.forEach((rows) => manager.query.mockResolvedValueOnce(rows));
  const queriedParams = () => manager.query.mock.calls.map(([, params]) => params);

  beforeEach(() => {
    manager.query.mockReset().mockResolvedValue([]);
    const entityManager = manager as unknown as EntityManager;
    const dataSource = {
      manager: entityManager,
      query: jest.fn(),
      transaction: jest.fn((_iso: string, cb: (m: EntityManager) => Promise<unknown>) =>
        cb(entityManager),
      ),
    };
    repository = new PgEvaluationHistoryRepository(dataSource as unknown as DataSource);
  });

  describe('isStudentParticipating', () => {
    it('returns true when attendance query returns exists=true', async () => {
      queueRows([[{ exists: true }]]);

      const result = await repository.isStudentParticipating(sessionId, studentId);

      expect(result).toBe(true);
    });

    it('queries attendance by session id plus student id', async () => {
      queueRows([[{ exists: true }]]);

      await repository.isStudentParticipating(sessionId, studentId);

      expect(queriedParams()).toEqual([[sessionId, studentId]]);
    });

    it('returns false when attendance query returns exists=false', async () => {
      queueRows([[{ exists: false }]]);

      const result = await repository.isStudentParticipating(sessionId, studentId);

      expect(result).toBe(false);
    });
  });

  describe('getHistory', () => {
    it('returns empty array when no students participated in the session', async () => {
      queueRows([[]]);

      const result = await repository.getHistory(sessionId);

      expect(result).toEqual([]);
    });

    it('stops after the participants query when nobody participated', async () => {
      queueRows([[]]);

      await repository.getHistory(sessionId);

      expect(queriedParams()).toEqual([[sessionId]]);
    });

    describe('with self peer tutor data for three students', () => {
      beforeEach(() => {
        queueRows(
          historyResponses({
            students: threeStudents,
            selfEvaluations: [
              { id: 'self-1', studentId: 'student-1', status: 'SUBMITTED', sessionScore: '8.50' },
              { id: 'self-2', studentId: 'student-2', status: 'SUBMITTED', sessionScore: '7.00' },
              { id: 'self-3', studentId: 'student-3', status: 'DRAFT', sessionScore: null },
            ],
            selfAdjustments: [{ evaluationId: 'self-1', newValue: '9.00' }],
            peerEvaluations: [
              { studentId: 'student-1', sessionScore: '8.00' },
              { studentId: 'student-1', sessionScore: '9.00' },
            ],
            tutorScores: [
              { studentId: 'student-1', criterionId: 'crit-1', score: '10.00' },
              { studentId: 'student-1', criterionId: 'crit-2', score: '8.00' },
            ],
          }),
        );
      });

      it('builds the comparison history row of every participating student', async () => {
        const result = await repository.getHistory(sessionId);

        expect(result).toEqual([
          {
            alunoId: 'student-1',
            nome: 'Ana Beatriz Souza',
            matricula: '20240001',
            notaAluno: 9.0,
            notaAlunoOriginal: 8.5,
            notaTutor: 9.2,
            notaPares: 8.5,
            avaliacoesPares: 2,
            situacaoAjuste: EvaluationAdjustmentSituation.AJUSTADA,
            origem: EvaluationHistoryOrigin.AUTOAVALIACAO,
          },
          {
            alunoId: 'student-2',
            nome: 'João Silva',
            matricula: '20240002',
            notaAluno: 7.0,
            notaAlunoOriginal: null,
            notaTutor: null,
            notaPares: null,
            avaliacoesPares: 0,
            situacaoAjuste: EvaluationAdjustmentSituation.SEM_AJUSTE,
            origem: EvaluationHistoryOrigin.AUTOAVALIACAO,
          },
          {
            alunoId: 'student-3',
            nome: 'Carlos',
            matricula: null,
            notaAluno: null,
            notaAlunoOriginal: null,
            notaTutor: null,
            notaPares: null,
            avaliacoesPares: 0,
            situacaoAjuste: EvaluationAdjustmentSituation.SEM_AJUSTE,
            origem: null,
          },
        ]);
      });

      it('queries every history source scoped to the session', async () => {
        await repository.getHistory(sessionId);

        expect(queriedParams()).toEqual(historyParams);
      });
    });

    it.each([
      { cargo: '10.00', expected: 9.44 },
      { cargo: '0.00', expected: 6.44 },
    ])(
      'calculates notaTutor $expected from session formula with cargo score $cargo',
      async ({ cargo, expected }) => {
        queueRows(
          historyResponses({
            students: anaOnly,
            tutorScores: [
              { studentId: 'student-1', criterionId: 'crit-1', score: '10.00', bonusScore: cargo },
              { studentId: 'student-1', criterionId: 'crit-2', score: '8.00', bonusScore: cargo },
            ],
          }),
        );

        const result = await repository.getHistory(sessionId);

        expect(result.map((item) => item.notaTutor)).toEqual([expected]);
      },
    );

    it('hides notaPares while the peer window is open with missing classmate submissions', async () => {
      queueRows(
        historyResponses({
          students: threeStudents,
          peerEvaluations: [{ studentId: 'student-1', sessionScore: '8.00' }],
          timing: openPeerWindowTiming(null),
        }),
      );

      const result = await repository.getHistory(sessionId);

      expect(result).toHaveLength(3);
      expect(result[0]).toMatchObject({ avaliacoesPares: 1, notaPares: null });
    });

    it('presents partial notaPares after peer evaluation window closes', async () => {
      queueRows(
        historyResponses({
          students: [
            { alunoId: 'student-1', nome: 'Ana', matricula: '20240001' },
            { alunoId: 'student-2', nome: 'Bruno', matricula: '20240002' },
            { alunoId: 'student-3', nome: 'Carla', matricula: '20240003' },
            { alunoId: 'student-4', nome: 'Diego', matricula: '20240004' },
          ],
          criteria: singleCriterion,
          peerEvaluations: [
            { studentId: 'student-1', sessionScore: '8.00' },
            { studentId: 'student-1', sessionScore: '6.00' },
          ],
          timing: openPeerWindowTiming(new Date('2020-01-01T00:00:00.000Z')),
        }),
      );

      const result = await repository.getHistory(sessionId);

      expect(result).toHaveLength(4);
      expect(result[0]).toMatchObject({ avaliacoesPares: 2, notaPares: 7 });
    });

    it('presents notaPares while peer evaluation window is open once all expected classmates submitted', async () => {
      queueRows(
        historyResponses({
          students: threeStudents,
          criteria: singleCriterion,
          peerEvaluations: [
            { studentId: 'student-1', sessionScore: '8.00' },
            { studentId: 'student-1', sessionScore: '9.00' },
          ],
          timing: openPeerWindowTiming(new Date('2099-01-01T00:00:00.000Z')),
        }),
      );

      const result = await repository.getHistory(sessionId);

      expect(result).toHaveLength(3);
      expect(result[0]).toMatchObject({ avaliacoesPares: 2, notaPares: 8.5 });
    });

    it('marks a peer-originated score as AJUSTADA keeping the original peer score', async () => {
      queueRows(
        historyResponses({
          students: [{ alunoId: 'student-1', nome: 'Diego Alves', matricula: '20240001' }],
          table: [{ id: 'table-1', name: 'Barema' }],
          criteria: singleCriterion,
          peerAdjustments: [{ studentId: 'student-1', previousValue: '8.50', newValue: '9.50' }],
          peerEvaluations: [{ studentId: 'student-1', sessionScore: '8.50' }],
        }),
      );

      const result = await repository.getHistory(sessionId);

      expect(result).toEqual([
        {
          alunoId: 'student-1',
          nome: 'Diego Alves',
          matricula: '20240001',
          notaAluno: null,
          notaAlunoOriginal: 8.5,
          notaTutor: null,
          notaPares: 9.5,
          avaliacoesPares: 1,
          situacaoAjuste: EvaluationAdjustmentSituation.AJUSTADA,
          origem: EvaluationHistoryOrigin.PARES,
        },
      ]);
    });
  });

  describe('getStudentComparison', () => {
    it('returns null when student did not participate in the session', async () => {
      queueRows([[]]);

      const result = await repository.getStudentComparison(sessionId, studentId);

      expect(result).toBeNull();
    });

    describe('when the student submitted the self-assessment', () => {
      const now = new Date('2026-10-01T14:00:00Z');
      const adjustmentRow = {
        previousValue: '8.50',
        newValue: '9.00',
        justification: 'Ajuste devido a liderança',
        authorId: 'tutor-1',
        authorName: 'Carlos Mendes',
        createdAt: now,
      };

      beforeEach(() => {
        queueRows([
          [{ alunoId: studentId, nome: 'Ana Souza', matricula: '20240001' }],
          [{ selfEvalReleased: true, selfEvalDeadline: new Date('2026-10-05T00:00:00Z') }],
          [
            { criterionId: 'crit-1', score: '9.50' },
            { criterionId: 'crit-2', score: '8.50' },
          ],
          [
            {
              id: 'peer-1',
              avaliadorId: 'student-2',
              avaliadorNome: 'João Silva',
              enviadaEm: now,
              notaConsolidada: '8.50',
            },
          ],
          [],
          [{ id: 'round-1', studentId, anonymous: false, decidedAt: now }],
          [
            { evaluationId: 'peer-1', criterionId: 'crit-1', score: '8.50' },
            { evaluationId: 'peer-1', criterionId: 'crit-2', score: '8.50' },
          ],
          [
            {
              id: 'self-1',
              studentId,
              status: 'SUBMITTED',
              submittedAt: now,
              sessionScore: '8.50',
            },
          ],
          defaultTable,
          [],
          [adjustmentRow],
          [
            { criterionId: 'crit-1', score: '8.00' },
            { criterionId: 'crit-2', score: '9.00' },
          ],
          [
            { id: 'crit-1', name: 'Critério 1', weight: 5, orderIndex: 1 },
            { id: 'crit-2', name: 'Critério 2', weight: 5, orderIndex: 2 },
          ],
          formula70x30,
          [adjustmentRow],
        ]);
      });

      it('returns full comparison details', async () => {
        const result = await repository.getStudentComparison(sessionId, studentId);

        expect(result).toEqual({
          aluno: { alunoId: studentId, nome: 'Ana Souza' },
          autoavaliacao: {
            status: 'ENVIADA',
            enviadaEm: now,
            notaConsolidada: 8.5,
            itens: [
              { criterioId: 'crit-1', nome: 'Critério 1', notaAluno: 8.0, notaTutor: 9.5 },
              { criterioId: 'crit-2', nome: 'Critério 2', notaAluno: 9.0, notaTutor: 8.5 },
            ],
          },
          pares: [
            {
              avaliadorId: 'student-2',
              avaliadorNome: 'João Silva',
              enviadaEm: now,
              notaConsolidada: 8.5,
              itens: [
                { criterioId: 'crit-1', nota: 8.5 },
                { criterioId: 'crit-2', nota: 8.5 },
              ],
            },
          ],
          planningPoker: null,
          ajustes: [
            {
              valorAnterior: 8.5,
              valorNovo: 9.0,
              justificativa: 'Ajuste devido a liderança',
              autor: { id: 'tutor-1', nome: 'Carlos Mendes' },
              ajustadoEm: now,
            },
          ],
        });
      });

      it('reads self items plus self adjustments by the self evaluation id', async () => {
        await repository.getStudentComparison(sessionId, studentId);

        expect(queriedParams()).toEqual([
          [sessionId, studentId],
          [sessionId],
          [sessionId, studentId],
          [sessionId, studentId],
          [sessionId],
          [sessionId, studentId],
          [['peer-1']],
          [sessionId, studentId],
          [sessionId],
          ['round-1'],
          ['round-1'],
          ['self-1'],
          ['table-1'],
          [sessionId],
          ['self-1'],
        ]);
      });
    });

    describe('when the student has no self-evaluation', () => {
      beforeEach(() => {
        queueRows([
          [{ alunoId: studentId, nome: 'Ana Souza', matricula: '20240001' }],
          [{ selfEvalReleased: false, selfEvalDeadline: null }],
          [],
          [],
          [],
          [],
          [],
          defaultTable,
          singleCriterion,
          [
            { type: 'CRITERIOS', weight: 100 },
            { type: 'PAPEL', weight: 0 },
          ],
          [],
        ]);
      });

      it('reports the self-assessment as unavailable without adjustments', async () => {
        const result = await repository.getStudentComparison(sessionId, studentId);

        expect(result?.autoavaliacao.status).toBe('INDISPONIVEL');
        expect(result?.autoavaliacao.notaConsolidada).toBeNull();
        expect(result?.ajustes).toEqual([]);
      });

      it('loads peer adjustments by session id plus student id', async () => {
        await repository.getStudentComparison(sessionId, studentId);

        expect(queriedParams()).toEqual([
          [sessionId, studentId],
          [sessionId],
          [sessionId, studentId],
          [sessionId, studentId],
          [sessionId],
          [sessionId, studentId],
          [sessionId, studentId],
          [sessionId],
          ['table-1'],
          [sessionId],
          [sessionId, studentId],
        ]);
      });
    });
  });
});
