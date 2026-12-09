import type { DataSource } from 'typeorm';
import { seedReviewEvaluationsIfEmpty } from './review-evaluations.seed';
import type { ReviewUsers } from './review-activities.seed';
import { queryParams, routeQuery, rows, type QueryRows } from './testing/sql-query-double';

const users = {
  tutor: { id: 'tutor-1' },
  coTutor: { id: 'tutor-2' },
  student1: { id: 'student-1' },
  student2: { id: 'student-2' },
} as ReviewUsers;

interface EvaluationRoutes {
  evaluations: QueryRows;
  session: QueryRows;
  criteria: QueryRows;
  insertedEvaluation: QueryRows;
}

function sequentialEvaluationIds(): QueryRows {
  let evaluationIndex = 0;
  return () => {
    evaluationIndex += 1;
    return [{ id: `evaluation-${evaluationIndex}` }];
  };
}

function createDataSource(overrides: Partial<EvaluationRoutes> = {}) {
  const routes: EvaluationRoutes = {
    evaluations: rows(),
    session: rows({ performance_table_id: 'table-1' }),
    criteria: rows({ id: 'criterion-1' }, { id: 'criterion-2' }),
    insertedEvaluation: sequentialEvaluationIds(),
    ...overrides,
  };
  const query = jest.fn(
    routeQuery([
      ['SELECT id FROM evaluations', routes.evaluations],
      ['SELECT performance_table_id FROM sessions', routes.session],
      ['SELECT id FROM performance_criteria', routes.criteria],
      ['INSERT INTO evaluations', routes.insertedEvaluation],
    ]),
  );
  return { dataSource: { query } as unknown as DataSource, query };
}

const seed = (dataSource: DataSource) =>
  seedReviewEvaluationsIfEmpty(dataSource, 'problem-1', 'session-1', users);

describe('seedReviewEvaluationsIfEmpty', () => {
  it('does nothing when the session already has evaluations', async () => {
    const { dataSource, query } = createDataSource({
      evaluations: rows({ id: 'existing-evaluation' }),
    });

    await seed(dataSource);

    expect(query).toHaveBeenCalledTimes(1);
    expect(queryParams(query, 'INSERT INTO')).toEqual([]);
  });

  it('does nothing when the session cannot be found', async () => {
    const { dataSource, query } = createDataSource({ session: rows() });

    await seed(dataSource);

    expect(query).toHaveBeenCalledTimes(2);
    expect(queryParams(query, 'INSERT INTO')).toEqual([]);
  });

  it('does nothing when the session table has no active criteria', async () => {
    const { dataSource, query } = createDataSource({ criteria: rows() });

    await seed(dataSource);

    expect(query).toHaveBeenCalledTimes(3);
    expect(queryParams(query, 'INSERT INTO')).toEqual([]);
  });

  describe('when the session has no evaluations yet', () => {
    let query: jest.Mock;

    beforeEach(async () => {
      const created = createDataSource();
      query = created.query;
      await seed(created.dataSource);
    });

    it('snapshots the session evaluation config', () => {
      expect(queryParams(query, 'INSERT INTO session_evaluation_configs')).toContainEqual([
        'session-1',
        'tutor-1',
        'table-1',
      ]);
    });

    it('snapshots the session evaluation criteria', () => {
      expect(queryParams(query, 'INSERT INTO session_evaluation_criteria')).toContainEqual([
        'session-1',
        'table-1',
      ]);
    });

    it('creates a self assessment for the first student', () => {
      expect(queryParams(query, 'SELF_ASSESSMENT')).toContainEqual([
        'student-1',
        'problem-1',
        'session-1',
        'table-1',
        8.5,
      ]);
    });

    it('creates a peer assessment from the second student about the first', () => {
      expect(queryParams(query, 'PEER_ASSESSMENT')).toContainEqual([
        'student-2',
        'student-1',
        'problem-1',
        'session-1',
        'table-1',
      ]);
    });

    it('creates evaluation items for the seeded evaluation', () => {
      expect(queryParams(query, 'INSERT INTO evaluation_items')).toContainEqual([
        'evaluation-1',
        'criterion-1',
        8.5,
      ]);
    });

    it('creates a tutor grade adjustment for the seeded evaluation', () => {
      expect(queryParams(query, 'INSERT INTO grade_adjustments')).toContainEqual([
        'evaluation-1',
        'tutor-1',
      ]);
    });
  });

  describe('when seed inserts return no ids', () => {
    let query: jest.Mock;

    beforeEach(async () => {
      const created = createDataSource({ insertedEvaluation: rows() });
      query = created.query;
      await seed(created.dataSource);
    });

    it('skips the evaluation items', () => {
      expect(queryParams(query, 'INSERT INTO evaluation_items')).toEqual([]);
    });

    it('skips the grade adjustment', () => {
      expect(queryParams(query, 'INSERT INTO grade_adjustments')).toEqual([]);
    });
  });
});
