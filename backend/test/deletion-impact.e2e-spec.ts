import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  PROBLEM_REPOSITORY,
  type ProblemRepository,
} from '@/problems/domain/repositories/problem.repository';
import {
  SESSION_REPOSITORY,
  type SessionRepository,
} from '@/sessions/domain/repositories/session.repository';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase, insertUser, type TestUser } from './helpers/fixtures';
import {
  createDeletionFixture,
  insertDeletionFeedback,
  insertDeletionSession,
  insertDeletionEvaluation,
  insertSessionActivity,
  type DeletionFixture,
} from './helpers/deletion-impact-fixtures';

const EMPTY_SESSION = {
  chamada: 0,
  papeis: 0,
  observacoes: 0,
  avaliacoes: 0,
  feedbacks: 0,
  avaliacaoGeral: 0,
};
const EMPTY_PROBLEM = {
  sessoes: 0,
  notas: 0,
  feedbacks: 0,
  avaliacoes: 0,
  entregas: 0,
  anexosGerais: 0,
};

const PROBLEM_CONFLICT = 'O problema não pode ser excluído pois possui registros vinculados.';
const SESSION_CONFLICT = 'A sessão não pode ser excluída pois possui registros vinculados.';

const conflict = (message: string, detalhes: object) => ({
  statusCode: 409,
  error: 'Conflict',
  message,
  detalhes,
});

const problemPath = (fixture: DeletionFixture) =>
  `/salas/${fixture.roomId}/problemas/${fixture.problemId}`;
const sessionPath = (fixture: DeletionFixture, id: string) =>
  `${problemPath(fixture)}/sessoes/${id}`;

interface ConflictDocument {
  paths: Record<
    string,
    {
      delete: {
        responses: Record<string, { content: Record<string, { schema: { $ref: string } }> }>;
      };
    }
  >;
  components: { schemas: Record<string, { properties: Record<string, unknown> }> };
}

describe('Deletion impact (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let fixture: DeletionFixture;

  const countRows = async (sql: string, id: string) => {
    const [row] = await db.query<[{ count: number }]>(sql, [id]);
    return row.count;
  };

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    db = created.moduleRef.get(DataSource);
  }, 30000);

  beforeEach(async () => {
    await cleanDatabase(db);
    fixture = await createDeletionFixture(app, db);
  }, 30000);

  afterAll(async () => {
    try {
      await cleanDatabase(db);
    } finally {
      await app.close();
    }
  }, 30000);

  describe('blocked problem deletion', () => {
    describe('a problem with general plus individual feedbacks without sessions', () => {
      const expected = { ...EMPTY_PROBLEM, feedbacks: 2 };

      beforeEach(async () => {
        await api(app, fixture.owner)
          .put(`${problemPath(fixture)}/feedbacks/geral`, { texto: 'Feedback geral.' })
          .expect(200);
        await api(app, fixture.owner)
          .put(`${problemPath(fixture)}/feedbacks/alunos/${fixture.student.id}`, {
            texto: 'Feedback individual.',
            nota: 0,
          })
          .expect(200);
      });

      it('counts both feedbacks in the problem impact', async () => {
        const impact = await api(app, fixture.owner)
          .get(`${problemPath(fixture)}/impacto-exclusao`)
          .expect(200);
        expect(impact.body).toEqual(expected);
      });

      it('refuses to delete the problem with the feedback details', async () => {
        const response = await api(app, fixture.owner).delete(problemPath(fixture)).expect(409);
        expect(response.body).toEqual(conflict(PROBLEM_CONFLICT, expected));
      });

      it('keeps the problem with its feedbacks after the refused deletion', async () => {
        await api(app, fixture.owner).delete(problemPath(fixture)).expect(409);
        await api(app, fixture.owner).get(problemPath(fixture)).expect(200);
        expect(
          await countRows(
            'SELECT COUNT(*)::int AS count FROM feedback WHERE problema_id = $1',
            fixture.problemId,
          ),
        ).toBe(2);
      });
    });

    describe('a problem with deliveries without sessions', () => {
      const expected = { ...EMPTY_PROBLEM, entregas: 1 };

      beforeEach(async () => {
        await api(app, fixture.student)
          .post(`${problemPath(fixture)}/entregas`, {
            url: 'https://github.com/uefs/pbl360-entrega',
          })
          .expect(201);
      });

      it('counts the delivery in the problem impact', async () => {
        const impact = await api(app, fixture.owner)
          .get(`${problemPath(fixture)}/impacto-exclusao`)
          .expect(200);
        expect(impact.body).toEqual(expected);
      });

      it('refuses to delete the problem with the delivery details', async () => {
        const response = await api(app, fixture.owner).delete(problemPath(fixture)).expect(409);
        expect(response.body).toEqual(conflict(PROBLEM_CONFLICT, expected));
      });

      it('keeps the problem with its delivery after the refused deletion', async () => {
        await api(app, fixture.owner).delete(problemPath(fixture)).expect(409);
        await api(app, fixture.owner).get(problemPath(fixture)).expect(200);
        expect(
          await countRows(
            'SELECT COUNT(*)::int AS count FROM problem_deliveries WHERE problem_id = $1',
            fixture.problemId,
          ),
        ).toBe(1);
      });
    });
  });

  describe('blocked session deletion', () => {
    describe('a session with a revised feedback beside a sibling session', () => {
      const expected = { ...EMPTY_SESSION, feedbacks: 1 };
      let sessionId: string;

      beforeEach(async () => {
        sessionId = await insertDeletionSession(db, fixture.problemId);
        const siblingId = await insertDeletionSession(db, fixture.problemId);
        await insertDeletionFeedback(db, fixture, siblingId);
        await insertDeletionFeedback(db, fixture);
        const feedbackPath = `/sessoes/${sessionId}/alunos/${fixture.student.id}/feedback`;
        await api(app, fixture.owner)
          .put(feedbackPath, { texto: 'Primeiro feedback.' })
          .expect(200);
        await api(app, fixture.owner)
          .put(feedbackPath, { texto: 'Feedback revisado.' })
          .expect(200);
      });

      it('counts only the feedback of the session itself in the impact', async () => {
        const impact = await api(app, fixture.owner)
          .get(`${sessionPath(fixture, sessionId)}/impacto-exclusao`)
          .expect(200);
        expect(impact.body).toEqual({ podeExcluir: false, ...expected });
      });

      it('refuses to delete the session with the feedback details', async () => {
        const response = await api(app, fixture.owner)
          .delete(sessionPath(fixture, sessionId))
          .expect(409);
        expect(response.body).toEqual(conflict(SESSION_CONFLICT, expected));
      });

      it('keeps the session with its feedback after the refused deletion', async () => {
        await api(app, fixture.owner).delete(sessionPath(fixture, sessionId)).expect(409);
        await api(app, fixture.owner).get(sessionPath(fixture, sessionId)).expect(200);
        expect(
          await countRows(
            'SELECT COUNT(*)::int AS count FROM feedback WHERE sessao_id = $1',
            sessionId,
          ),
        ).toBe(1);
      });
    });

    describe('a session with a general evaluation', () => {
      const expected = { ...EMPTY_SESSION, avaliacaoGeral: 1 };
      let sessionId: string;

      beforeEach(async () => {
        sessionId = await insertDeletionSession(db, fixture.problemId);
        await api(app, fixture.owner)
          .put(`/sessoes/${sessionId}/avaliacao-geral`, { texto: 'Relato da sessão.' })
          .expect(200);
      });

      it('counts the general session evaluation in the impact', async () => {
        const impact = await api(app, fixture.owner)
          .get(`${sessionPath(fixture, sessionId)}/impacto-exclusao`)
          .expect(200);
        expect(impact.body).toEqual({ podeExcluir: false, ...expected });
      });

      it('refuses to delete the session with structured details', async () => {
        const response = await api(app, fixture.owner)
          .delete(sessionPath(fixture, sessionId))
          .expect(409);
        expect(response.body).toEqual(conflict(SESSION_CONFLICT, expected));
      });

      it('keeps the general evaluation after the refused deletion', async () => {
        await api(app, fixture.owner).delete(sessionPath(fixture, sessionId)).expect(409);
        await api(app, fixture.owner).get(`/sessoes/${sessionId}/avaliacao-geral`).expect(200);
      });
    });
  });

  describe('a session with evaluations attendance roles observations plus feedbacks', () => {
    const expectedSession = {
      chamada: 1,
      papeis: 1,
      observacoes: 1,
      avaliacoes: 1,
      feedbacks: 1,
      avaliacaoGeral: 0,
    };
    const expectedProblem = {
      sessoes: 1,
      notas: 1,
      avaliacoes: 1,
      feedbacks: 2,
      entregas: 0,
      anexosGerais: 0,
    };
    let sessionId: string;

    beforeEach(async () => {
      sessionId = await insertDeletionSession(db, fixture.problemId);
      await insertDeletionFeedback(db, fixture, sessionId);
      await insertDeletionFeedback(db, fixture);
      await insertDeletionEvaluation(db, fixture, sessionId);
      await insertSessionActivity(db, fixture, sessionId);
      await db.query(
        'INSERT INTO problem_grades (problem_id, student_id, grade, formula_version) VALUES ($1, $2, 0, 1)',
        [fixture.problemId, fixture.student.id],
      );
    });

    it('reports every kind of session record in the session impact', async () => {
      const sessionImpact = await api(app, fixture.owner)
        .get(`${sessionPath(fixture, sessionId)}/impacto-exclusao`)
        .expect(200);
      expect(sessionImpact.body).toEqual({ podeExcluir: false, ...expectedSession });
    });

    it('reports every kind of problem record in the problem impact', async () => {
      const problemImpact = await api(app, fixture.owner)
        .get(`${problemPath(fixture)}/impacto-exclusao`)
        .expect(200);
      expect(problemImpact.body).toEqual(expectedProblem);
    });

    it('returns the session counts when refusing the session deletion', async () => {
      const response = await api(app, fixture.owner)
        .delete(sessionPath(fixture, sessionId))
        .expect(409);
      expect(response.body).toMatchObject({ detalhes: expectedSession });
    });

    it('returns the problem counts when refusing the problem deletion', async () => {
      const response = await api(app, fixture.owner).delete(problemPath(fixture)).expect(409);
      expect(response.body).toMatchObject({ detalhes: expectedProblem });
    });
  });

  describe('allowed deletion', () => {
    it('does not include feedbacks from another problem', async () => {
      const [other] = await db.query<[{ id: string }]>(
        `INSERT INTO problems (room_id, title, order_index, created_by) VALUES ($1, 'Outro problema', 2, $2) RETURNING id;`,
        [fixture.roomId, fixture.owner.id],
      );
      await insertDeletionFeedback(db, { ...fixture, problemId: other.id });
      const impact = await api(app, fixture.owner)
        .get(`${problemPath(fixture)}/impacto-exclusao`)
        .expect(200);
      expect(impact.body).toEqual(EMPTY_PROBLEM);
      await api(app, fixture.owner).delete(problemPath(fixture)).expect(204);
    });

    it('reports an empty session as deletable', async () => {
      const sessionId = await insertDeletionSession(db, fixture.problemId);
      const impact = await api(app, fixture.owner)
        .get(`${sessionPath(fixture, sessionId)}/impacto-exclusao`)
        .expect(200);
      expect(impact.body).toEqual({ podeExcluir: true, ...EMPTY_SESSION });
    });

    it('deletes the problem once its empty session is deleted', async () => {
      const sessionId = await insertDeletionSession(db, fixture.problemId);
      await api(app, fixture.owner).delete(sessionPath(fixture, sessionId)).expect(204);
      await api(app, fixture.owner).delete(problemPath(fixture)).expect(204);
    });
  });

  describe('transactional recheck', () => {
    afterEach(() => jest.restoreAllMocks());

    it('rechecks feedbacks inside the problem deletion transaction', async () => {
      await insertDeletionFeedback(db, fixture);
      jest
        .spyOn(app.get<ProblemRepository>(PROBLEM_REPOSITORY), 'getDeletionImpact')
        .mockResolvedValueOnce({
          sessions: 0,
          grades: 0,
          feedbacks: 0,
          evaluations: 0,
          deliveries: 0,
          problemAttachments: 0,
        });
      const response = await api(app, fixture.owner).delete(problemPath(fixture)).expect(409);
      expect(response.body).toMatchObject({ detalhes: { ...EMPTY_PROBLEM, feedbacks: 1 } });
      await api(app, fixture.owner).get(problemPath(fixture)).expect(200);
    });

    it('rechecks feedbacks inside the session deletion transaction', async () => {
      const sessionId = await insertDeletionSession(db, fixture.problemId);
      await insertDeletionFeedback(db, fixture, sessionId);
      jest
        .spyOn(app.get<SessionRepository>(SESSION_REPOSITORY), 'getDeletionImpact')
        .mockResolvedValueOnce(EMPTY_SESSION);
      const response = await api(app, fixture.owner)
        .delete(sessionPath(fixture, sessionId))
        .expect(409);
      expect(response.body).toMatchObject({ detalhes: { ...EMPTY_SESSION, feedbacks: 1 } });
      await api(app, fixture.owner).get(sessionPath(fixture, sessionId)).expect(200);
    });
  });

  describe('access to deletion impact', () => {
    let outsider: TestUser;
    let sessionId: string;

    const targetPath = (target: 'problem' | 'session') =>
      ({ problem: problemPath(fixture), session: sessionPath(fixture, sessionId) })[target];

    beforeEach(async () => {
      outsider = await insertUser(app, db, 'outsider417@test.local');
      sessionId = await insertDeletionSession(db, fixture.problemId);
      await insertDeletionFeedback(db, fixture, sessionId);
    });

    it.each(['problem', 'session'] as const)(
      'requires authentication for the %s impact routes',
      async (target) => {
        await api(app)
          .get(`${targetPath(target)}/impacto-exclusao`)
          .expect(401);
        await api(app).delete(targetPath(target)).expect(401);
      },
    );

    it.each(['problem', 'session'] as const)(
      'does not reveal %s counts to tutors from another room',
      async (target) => {
        const impact = await api(app, outsider)
          .get(`${targetPath(target)}/impacto-exclusao`)
          .expect(403);
        const deletion = await api(app, outsider).delete(targetPath(target)).expect(403);
        expect(impact.body).not.toHaveProperty('detalhes');
        expect(deletion.body).not.toHaveProperty('detalhes');
      },
    );

    it('keeps the session reachable for the outsider checks', async () => {
      await api(app, fixture.owner).get(sessionPath(fixture, sessionId)).expect(200);
      await api(app, outsider).get(sessionPath(fixture, sessionId)).expect(403);
    });

    it('rejects nonexistent or mismatched parents before returning impact', async () => {
      const otherProblem = `/salas/${fixture.roomId}/problemas/${randomUUID()}`;
      await api(app, fixture.owner).get(`${otherProblem}/impacto-exclusao`).expect(404);
      await api(app, fixture.owner).delete(otherProblem).expect(404);
      await api(app, fixture.owner)
        .get(`${otherProblem}/sessoes/${sessionId}/impacto-exclusao`)
        .expect(404);
      await api(app, fixture.owner).delete(`${otherProblem}/sessoes/${sessionId}`).expect(404);
    });
  });

  describe('conflict documentation', () => {
    let document: ConflictDocument;

    beforeAll(async () => {
      document = (await api(app).get('/docs/json').expect(200)).body as ConflictDocument;
    });

    it('points the problem deletion conflict to its schema', () => {
      expect(
        document.paths['/api/salas/{roomId}/problemas/{problemId}']!.delete.responses['409']!
          .content['application/json']!.schema.$ref,
      ).toBe('#/components/schemas/ProblemDeletionConflictDto');
    });

    it('points the session deletion conflict to its schema', () => {
      expect(
        document.paths['/api/salas/{roomId}/problemas/{problemId}/sessoes/{sessionId}']!.delete
          .responses['409']!.content['application/json']!.schema.$ref,
      ).toBe('#/components/schemas/SessionDeletionConflictDto');
    });

    it('documents the details carried by the conflict schemas', () => {
      const { schemas } = document.components;
      expect(schemas.ProblemDeletionConflictDto!.properties).toHaveProperty('detalhes');
      expect(schemas.ProblemDeletionImpactDto!.properties).toHaveProperty('entregas');
      expect(schemas.SessionDeletionConflictDto!.properties).toHaveProperty('detalhes');
    });
  });
});
