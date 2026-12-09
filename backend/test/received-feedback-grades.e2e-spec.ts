import type { INestApplication } from '@nestjs/common';
import type {
  OpenAPIObject,
  SchemaObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { DataSource } from 'typeorm';
import type { ReceivedFeedbackResponseDto } from '@/feedbacks/application/dtos/received-feedback-response.dto';
import type { ReceivedProblemFeedbacksResponseDto } from '@/feedbacks/application/dtos/received-problem-feedbacks-response.dto';
import type { GradesResponseDto } from '@/grades/application/dtos/grades-response.dto';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase } from './helpers/fixtures';
import {
  createFeedbackGradeFixture,
  evaluationItems,
  type FeedbackGradeFixture,
} from './helpers/received-feedback-grade-fixtures';

type SessionRoute = (fixture: FeedbackGradeFixture) => string;

const SESSION_GRADE_ROUTES: [string, SessionRoute][] = [
  ['/sessoes/:id/feedbacks/meu-feedback', (f) => `/sessoes/${f.sessionId}/feedbacks/meu-feedback`],
  ['/sessoes/:id/meu-feedback', (f) => `/sessoes/${f.sessionId}/meu-feedback`],
];

const PRIVATE_ROUTES: [string, SessionRoute][] = [
  [
    '/minhas-salas/:salaId/problemas/:problemaId/feedbacks',
    (f) => `/minhas-salas/${f.roomId}/problemas/${f.problemId}/feedbacks`,
  ],
  ...SESSION_GRADE_ROUTES,
  [
    '/salas/:salaId/problemas/:problemaId/meus-feedbacks',
    (f) => `/salas/${f.roomId}/problemas/${f.problemId}/meus-feedbacks`,
  ],
];

const findStudentRow = (grades: GradesResponseDto, studentId: string) =>
  grades.alunos.find((row) => row.alunoId === studentId);

describe('Associated grades in received feedbacks (e2e)', () => {
  let app: INestApplication, db: DataSource, fixture: FeedbackGradeFixture;
  const routes = {
    problem: () => `/salas/${fixture.roomId}/problemas/${fixture.problemId}`,
    problemFeedback: () =>
      `/minhas-salas/${fixture.roomId}/problemas/${fixture.problemId}/feedbacks`,
    sessionFeedback: () => `/sessoes/${fixture.sessionId}/feedbacks/meu-feedback`,
  };
  const save = (
    send: boolean,
    first = 7,
    second = 9,
    session = fixture.sessionId,
    student = fixture.student.id,
    justification?: string,
  ) =>
    api(app, fixture.tutor)
      .put(`/sessoes/${session}/avaliacoes/${student}`, {
        itens: evaluationItems(fixture, first, second),
        enviar: send,
        justificativa: justification,
      })
      .expect(200);
  const readProblem = async (student = fixture.student) => {
    const response = await api(app, student).get(routes.problemFeedback()).expect(200);
    return response.body as ReceivedProblemFeedbacksResponseDto;
  };
  const readTutorGrades = async () => {
    const response = await api(app, fixture.tutor).get(`${routes.problem()}/notas`).expect(200);
    return response.body as GradesResponseDto;
  };

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    db = created.moduleRef.get(DataSource);
  }, 30000);
  afterAll(async () => {
    await cleanDatabase(db);
    await app.close();
  }, 30000);
  beforeEach(async () => {
    await cleanDatabase(db);
    fixture = await createFeedbackGradeFixture(app, db);
    await api(app, fixture.tutor)
      .put(`${routes.problem()}/feedbacks/geral`, { texto: 'Feedback geral do problema.' })
      .expect(200);
    await api(app, fixture.tutor)
      .put(`${routes.problem()}/feedbacks/alunos/${fixture.student.id}`, {
        texto: 'Feedback individual do aluno.',
        nota: 9.5,
      })
      .expect(200);
    await api(app, fixture.tutor)
      .put(`/sessoes/${fixture.sessionId}/alunos/${fixture.student.id}/feedback`, {
        texto: 'Feedback da primeira sessão.',
      })
      .expect(200);
  });

  describe('evaluation release', () => {
    describe('before the tutor sends the evaluation', () => {
      beforeEach(async () => {
        await save(false);
      });

      it('keeps the final grade null without exposing the individual feedback', async () => {
        const result = await readProblem();

        expect(result).toMatchObject({ notaFinal: null, geral: { nota: null } });
        expect(result).not.toHaveProperty('individual');
      });

      it('hides the grade of every problem feedback', async () => {
        const result = await readProblem();

        expect(result.feedbacks.every((feedback) => feedback.nota === null)).toBe(true);
      });

      it('hides the feedback of every session', async () => {
        const result = await readProblem();

        expect(result.sessoes.every((session) => session.feedback === null)).toBe(true);
      });

      it('returns no feedback from the session feedback route', async () => {
        const session = await api(app, fixture.student).get(routes.sessionFeedback()).expect(200);

        expect(session.body).toBeNull();
      });
    });

    describe('after the tutor sends the evaluation', () => {
      beforeEach(async () => {
        await save(true);
      });

      it('releases the calculated final grade without exposing the individual feedback', async () => {
        const result = await readProblem();

        expect(result).toMatchObject({ notaFinal: 8.5, geral: { nota: 8.5 } });
        expect(result).not.toHaveProperty('individual');
      });

      it('attaches the calculated grade to the session feedback entry', async () => {
        const result = await readProblem();

        expect(result.feedbacks).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ tipo: 'SESSAO', sessaoId: fixture.sessionId, nota: 8.5 }),
            expect.objectContaining({ tipo: 'GERAL', nota: 8.5 }),
          ]),
        );
      });

      it('releases the final grade through the legacy problem route', async () => {
        const legacy = await api(app, fixture.student)
          .get(`${routes.problem()}/meus-feedbacks`)
          .expect(200);

        expect((legacy.body as ReceivedProblemFeedbacksResponseDto).notaFinal).toBe(8.5);
      });

      it.each(SESSION_GRADE_ROUTES)(
        'releases the session grade privately through %s',
        async (_label, route) => {
          await readProblem();

          const response = await api(app, fixture.student).get(route(fixture)).expect(200);

          expect(response.body as ReceivedFeedbackResponseDto).toMatchObject({
            nota: 8.5,
            novo: false,
            autor: { id: fixture.tutor.id },
          });
          expect(response.body).not.toHaveProperty('itens');
          expect(response.headers['cache-control']).toBe('private, no-store');
        },
      );

      it('stores no problem grade when the student reads before any tutor report read', async () => {
        await readProblem();
        await api(app, fixture.student).get(`${routes.problem()}/meus-feedbacks`).expect(200);
        await api(app, fixture.student).get(routes.sessionFeedback()).expect(200);

        expect(await db.query<unknown[]>('SELECT * FROM problem_grades')).toEqual([]);
      });
    });
  });

  describe('grade-only session feedback', () => {
    const clearFirstSessionText = async () => {
      await save(true, 8, 10, fixture.sessionId, fixture.student.id);
      await api(app, fixture.tutor)
        .put(`/sessoes/${fixture.sessionId}/alunos/${fixture.student.id}/feedback`, { texto: '' })
        .expect(200);
    };

    it('returns the session grade with null text when no textual feedback exists', async () => {
      await save(true, 7, 9, fixture.otherSessionId, fixture.student.id);

      const response = await api(app, fixture.student)
        .get(`/sessoes/${fixture.otherSessionId}/meu-feedback`)
        .expect(200);

      expect(response.body as ReceivedFeedbackResponseDto).toMatchObject({
        id: null,
        texto: null,
        nota: 8.5,
        novo: false,
        editadoEm: null,
        autor: { id: fixture.tutor.id },
      });
    });

    it('lists the session without textual feedback with its grade in the problem feedback', async () => {
      await save(true, 7, 9, fixture.otherSessionId, fixture.student.id);

      const problem = await readProblem();

      expect(
        problem.sessoes.find((s) => s.sessaoId === fixture.otherSessionId)?.feedback,
      ).toMatchObject({ id: null, texto: null, nota: 8.5, novo: false });
    });

    it('returns the session grade with null text after the tutor clears the text', async () => {
      await clearFirstSessionText();

      const response = await api(app, fixture.student)
        .get(`/sessoes/${fixture.sessionId}/meu-feedback`)
        .expect(200);

      expect(response.body as ReceivedFeedbackResponseDto).toMatchObject({
        id: null,
        texto: null,
        nota: 9.5,
        novo: false,
        autor: { id: fixture.tutor.id },
      });
    });

    it('lists the session with cleared text with its grade in the problem feedback', async () => {
      await clearFirstSessionText();

      const problem = await readProblem();

      expect(problem.sessoes.find((s) => s.sessaoId === fixture.sessionId)?.feedback).toMatchObject(
        { id: null, texto: null, nota: 9.5, novo: false },
      );
    });

    it('returns no feedback to a colleague whose evaluation is still a draft', async () => {
      await save(true, 7, 9, fixture.otherSessionId, fixture.student.id);
      await save(false, 8, 8, fixture.otherSessionId, fixture.colleague.id);

      const draft = await api(app, fixture.colleague)
        .get(`/sessoes/${fixture.otherSessionId}/meu-feedback`)
        .expect(200);

      expect(draft.body).toBeNull();
    });

    it('records no session feedback view on grade-only reads', async () => {
      await save(true, 7, 9, fixture.otherSessionId, fixture.student.id);
      await api(app, fixture.student)
        .get(`/sessoes/${fixture.otherSessionId}/meu-feedback`)
        .expect(200);
      await clearFirstSessionText();
      await api(app, fixture.student).get(`/sessoes/${fixture.sessionId}/meu-feedback`).expect(200);
      await readProblem();

      const sessionViews = await db.query<unknown[]>(
        `SELECT fv.* FROM feedback_views fv
         JOIN feedback f ON f.id = fv.feedback_id
         WHERE f.escopo = 'SESSAO';`,
      );
      expect(sessionViews).toEqual([]);
    });
  });

  describe('final grade calculation', () => {
    describe('with a draft session holding an absence', () => {
      beforeEach(async () => {
        await save(true);
        await save(false, 0, 0, fixture.otherSessionId);
        await db.query(
          "INSERT INTO attendances (session_id, student_id, status, recorded_by) VALUES ($1, $2, 'ABSENT', $3)",
          [fixture.otherSessionId, fixture.student.id, fixture.tutor.id],
        );
      });

      it('counts the draft absence session in the tutor grade report', async () => {
        const grades = await readTutorGrades();

        expect(findStudentRow(grades, fixture.student.id)?.notaFinal).toBe(4.3);
      });

      it('releases a final grade that ignores the draft session', async () => {
        expect((await readProblem()).notaFinal).toBe(8.5);
      });

      it('stores the tutor report grade in problem grades', async () => {
        await readTutorGrades();
        await readProblem();

        const [stored] = await db.query<[{ grade: string }]>(
          'SELECT grade FROM problem_grades WHERE problem_id = $1 AND student_id = $2',
          [fixture.problemId, fixture.student.id],
        );
        expect(Number(stored.grade)).toBe(4.3);
      });
    });

    describe('with weighted sessions where the second scores zero', () => {
      beforeEach(async () => {
        await save(true);
        await save(true, 0, 0, fixture.otherSessionId);
        await api(app, fixture.tutor)
          .put(`${routes.problem()}/formula-final`, {
            sessoes: [
              { sessaoId: fixture.sessionId, peso: 3 },
              { sessaoId: fixture.otherSessionId, peso: 1 },
            ],
          })
          .expect(200);
        await api(app, fixture.tutor)
          .put(`/sessoes/${fixture.otherSessionId}/alunos/${fixture.student.id}/feedback`, {
            texto: 'Nota zero registrada.',
          })
          .expect(200);
      });

      it('applies the configured problem weights to the released final grade', async () => {
        expect((await readProblem()).notaFinal).toBe(6.4);
      });

      it('keeps a zero session grade instead of hiding it', async () => {
        const result = await readProblem();

        expect(
          result.sessoes.find((session) => session.sessaoId === fixture.otherSessionId)?.feedback
            ?.nota,
        ).toBe(0);
      });

      it('releases the same final grade shown in the tutor report', async () => {
        const result = await readProblem();
        const grades = await readTutorGrades();

        expect(findStudentRow(grades, fixture.student.id)?.notaFinal).toBe(result.notaFinal);
      });
    });

    describe('grade adjustments', () => {
      it('reflects justified tutor adjustments on the next feedback read', async () => {
        await save(true);
        expect((await readProblem()).notaFinal).toBe(8.5);
        await save(
          true,
          8,
          10,
          fixture.sessionId,
          fixture.student.id,
          'Correção após revisão da avaliação.',
        );
        const result = await readProblem();
        expect(result.notaFinal).toBe(9.5);
        expect(result.sessoes[0]?.feedback).toMatchObject({ nota: 9.5, novo: false });
      });

      it('includes the recorded role score using the same rounding as the grade report', async () => {
        await db.query(
          "INSERT INTO session_roles (session_id, student_id, role, role_score) VALUES ($1, $2, 'COORDINATOR', 5)",
          [fixture.sessionId, fixture.student.id],
        );
        await save(true);
        const result = await readProblem();
        expect(result.sessoes[0]?.feedback?.nota).toBe(7.5);
        expect(result.notaFinal).toBe(7.5);
      });
    });
  });

  describe('privacy', () => {
    it('does not release any grade for a student just because a colleague was evaluated', async () => {
      await save(true, 10, 10, fixture.sessionId, fixture.colleague.id);
      const response = await api(app, fixture.student)
        .get(`${routes.problemFeedback()}?alunoId=${fixture.colleague.id}`)
        .expect(200);
      const body = response.body as ReceivedProblemFeedbacksResponseDto;
      expect(body.notaFinal).toBeNull();
      expect(body.feedbacks.every((feedback) => feedback.nota === null)).toBe(true);
      const colleague = await readProblem(fixture.colleague);
      expect(colleague.notaFinal).toBe(10);
      expect(colleague).not.toHaveProperty('individual');
    });

    it.each(PRIVATE_ROUTES)('keeps the feedback grade route %s private', async (_label, route) => {
      await save(true);

      await api(app).get(route(fixture)).expect(401);
      await api(app, fixture.outsider).get(route(fixture)).expect(403);
      await api(app, fixture.tutor).get(route(fixture)).expect(403);
      expect(await db.query<unknown[]>('SELECT * FROM feedback_views')).toEqual([]);
    });
  });

  describe('OpenAPI document', () => {
    it.each([
      '/api/minhas-salas/{salaId}/problemas/{problemaId}/feedbacks',
      '/api/sessoes/{sessaoId}/feedbacks/meu-feedback',
    ])('documents the success plus forbidden responses of %s', async (path) => {
      const response = await api(app).get('/docs/json').expect(200);
      const document = response.body as OpenAPIObject;

      expect(document.paths[path]?.get?.responses['200']).toBeDefined();
      expect(document.paths[path]?.get?.responses['403']).toBeDefined();
    });

    it('documents the associated session score as a nullable number', async () => {
      const response = await api(app).get('/docs/json').expect(200);
      const schemas = (response.body as OpenAPIObject).components!.schemas!;

      expect((schemas.ReceivedFeedbackResponseDto as SchemaObject).properties?.nota).toMatchObject({
        type: 'number',
        nullable: true,
      });
    });

    it('documents the released final grade as a nullable number', async () => {
      const response = await api(app).get('/docs/json').expect(200);
      const schemas = (response.body as OpenAPIObject).components!.schemas!;

      expect(
        (schemas.ReceivedProblemFeedbacksResponseDto as SchemaObject).properties?.notaFinal,
      ).toMatchObject({ type: 'number', nullable: true });
    });
  });
});
