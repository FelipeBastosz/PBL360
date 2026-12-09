import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase, insertUser, type TestUser } from './helpers/fixtures';

interface SelfAssessmentBody {
  status: string;
  notaConsolidada?: number;
  criterios: { id: string; nome: string; peso: number; notaMaxima: number }[];
  itens: { criterioId: string; nota: number }[];
}

interface StudentEvaluationSummaryBody {
  autoavaliacao: { liberada: boolean; status: string };
  feedback: { disponivel: boolean; novo: boolean };
}

interface ErrorBody {
  message: string;
}

interface SelfAssessmentFixture {
  tutor: TestUser;
  student: TestUser;
  absentStudent: TestUser;
  sessionId: string;
  problemId: string;
  firstCriterionId: string;
  secondCriterionId: string;
}

const seedSelfAssessmentSession = async (
  app: INestApplication,
  db: DataSource,
): Promise<SelfAssessmentFixture> => {
  const tutor = await insertUser(app, db, 'self-tutor@uefs.br');
  const student = await insertUser(app, db, 'self-student@discente.uefs.br', UserType.STUDENT);
  const absentStudent = await insertUser(
    app,
    db,
    'absent-student@discente.uefs.br',
    UserType.STUDENT,
  );
  const [room] = await db.query<[{ id: string }]>(
    `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
     VALUES ($1, 'Sala autoavaliação', 'EXA123', 'SELF1234', '2026.2', true)
     RETURNING id;`,
    [tutor.id],
  );
  await db.query(`INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);`, [
    room.id,
    tutor.id,
  ]);
  await db.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2), ($1, $3);', [
    room.id,
    student.id,
    absentStudent.id,
  ]);
  const [table] = await db.query<[{ id: string }]>(
    `INSERT INTO performance_tables (tutor_id, name, is_default)
     VALUES ($1, 'Tabela da autoavaliação', FALSE) RETURNING id;`,
    [tutor.id],
  );
  const criteria = await db.query<{ id: string }[]>(
    `INSERT INTO performance_criteria (performance_table_id, name, order_index, weight)
     VALUES ($1, 'Participação', 1, 1), ($1, 'Autonomia', 2, 3) RETURNING id;`,
    [table.id],
  );
  const [problem] = await db.query<[{ id: string }]>(
    `INSERT INTO problems (room_id, title, order_index, created_by)
     VALUES ($1, 'Problema da sessão', 1, $2) RETURNING id;`,
    [room.id, tutor.id],
  );
  const [session] = await db.query<[{ id: string }]>(
    `INSERT INTO sessions (
       problem_id, performance_table_id, title, date, order_index, status,
       self_eval_released, self_eval_deadline
     ) VALUES ($1, $2, 'Sessão avaliada', '2026-10-05', 1, 'agendada', true, '2099-10-05')
     RETURNING id;`,
    [problem.id, table.id],
  );
  await db.query(
    `INSERT INTO attendances (session_id, student_id, recorded_by, status)
     VALUES ($1, $2, $3, 'PRESENT'), ($1, $4, $3, 'ABSENT');`,
    [session.id, student.id, tutor.id, absentStudent.id],
  );
  return {
    tutor,
    student,
    absentStudent,
    sessionId: session.id,
    problemId: problem.id,
    firstCriterionId: criteria[0]!.id,
    secondCriterionId: criteria[1]!.id,
  };
};

const summaryPath = (fx: SelfAssessmentFixture) => `/sessoes/${fx.sessionId}/minhas-avaliacoes`;
const assessmentPath = (fx: SelfAssessmentFixture) => `/sessoes/${fx.sessionId}/autoavaliacao`;
const feedbackPath = (fx: SelfAssessmentFixture) => `/sessoes/${fx.sessionId}/meu-feedback`;

describe('Student self-assessment (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let fx: SelfAssessmentFixture;

  const items = (first = 7, second = 9) => [
    { criterioId: fx.firstCriterionId, nota: first },
    { criterioId: fx.secondCriterionId, nota: second },
  ];

  beforeAll(async () => {
    const fixture = await createTestApp();
    app = fixture.app;
    db = fixture.moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await cleanDatabase(db);
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(db);
    fx = await seedSelfAssessmentSession(app, db);
  });

  describe('assessment workflow', () => {
    it('serves a pending summary before any submission', async () => {
      const summary = await api(app, fx.student).get(summaryPath(fx)).expect(200);

      expect(summary.body as StudentEvaluationSummaryBody).toMatchObject({
        autoavaliacao: { liberada: true, status: 'PENDENTE' },
        feedback: { disponivel: false, novo: false },
      });
    });

    it('serves a pending form with the session criteria', async () => {
      const form = await api(app, fx.student).get(assessmentPath(fx)).expect(200);
      const formBody = form.body as SelfAssessmentBody;

      expect(formBody).toMatchObject({ status: 'PENDENTE', participou: true, itens: [] });
      expect(formBody.criterios).toEqual(
        expect.arrayContaining([
          { id: fx.firstCriterionId, nome: 'Participação', peso: 1, notaMaxima: 10, ordem: 1 },
        ]),
      );
    });

    it('saves a draft without submitting', async () => {
      const draft = await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items(6, 8), enviar: false })
        .expect(200);

      expect(draft.body as SelfAssessmentBody).toMatchObject({ status: 'RASCUNHO' });
    });

    it('submits a draft with the consolidated grade', async () => {
      await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items(6, 8), enviar: false })
        .expect(200);

      const submitted = await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items(7, 9), enviar: true })
        .expect(200);

      expect(submitted.body as SelfAssessmentBody).toMatchObject({
        status: 'ENVIADA',
        notaConsolidada: 8.5,
      });
    });

    it('rejects a second submission', async () => {
      await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items(7, 9), enviar: true })
        .expect(200);

      await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items(), enviar: true })
        .expect(409);
    });
  });

  describe('submission locks', () => {
    it('rejects an absent student', async () => {
      await api(app, fx.absentStudent)
        .put(assessmentPath(fx), { itens: items(), enviar: true })
        .expect(423);
    });

    it('rejects an excused student', async () => {
      await db.query(
        "UPDATE attendances SET status = 'EXCUSED' WHERE session_id = $1 AND student_id = $2;",
        [fx.sessionId, fx.absentStudent.id],
      );

      await api(app, fx.absentStudent)
        .put(assessmentPath(fx), { itens: items(), enviar: true })
        .expect(423);
    });

    it('rejects a submission while the release is disabled', async () => {
      await db.query('UPDATE sessions SET self_eval_released = FALSE WHERE id = $1;', [
        fx.sessionId,
      ]);

      await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items(), enviar: true })
        .expect(423);
    });

    it('rejects a submission after the deadline expired', async () => {
      await db.query(
        'UPDATE sessions SET self_eval_released = TRUE, self_eval_deadline = $2 WHERE id = $1;',
        [fx.sessionId, new Date(Date.now() - 60_000)],
      );

      await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items(), enviar: true })
        .expect(423);
    });

    it('rejects an incomplete submission', async () => {
      await db.query('UPDATE sessions SET self_eval_deadline = NULL WHERE id = $1;', [
        fx.sessionId,
      ]);

      await api(app, fx.student)
        .put(assessmentPath(fx), { itens: items().slice(0, 1), enviar: true })
        .expect(422);
    });

    it('rejects tutor evaluation while self-assessment is active in the session', async () => {
      const res = await api(app, fx.tutor)
        .put(`/sessoes/${fx.sessionId}/avaliacoes/${fx.student.id}`, {
          itens: items(),
          enviar: true,
        })
        .expect(409);
      expect((res.body as ErrorBody).message).toBe(
        'A avaliação direta do tutor está bloqueada enquanto a autoavaliação ou pares estiver ativa na sessão.',
      );
    });
  });

  describe('session feedback', () => {
    const feedbackFlags = async () =>
      (
        (await api(app, fx.student).get(summaryPath(fx)).expect(200))
          .body as StudentEvaluationSummaryBody
      ).feedback;

    beforeEach(async () => {
      await db.query('UPDATE sessions SET self_eval_released = FALSE WHERE id = $1;', [
        fx.sessionId,
      ]);
      await api(app, fx.tutor)
        .put(`/sessoes/${fx.sessionId}/avaliacoes/${fx.student.id}`, {
          itens: items(),
          enviar: true,
        })
        .expect(200);
      await db.query(
        `INSERT INTO feedback (autor_id, problema_id, destinatario_id, sessao_id, escopo, texto)
         VALUES ($1, $2, $3, $4, 'SESSAO', 'Boa participação.');`,
        [fx.tutor.id, fx.problemId, fx.student.id, fx.sessionId],
      );
    });

    it('marks unread feedback as new in the summary', async () => {
      expect(await feedbackFlags()).toMatchObject({ disponivel: true, novo: true });
    });

    it('returns the feedback content to the student', async () => {
      const feedback = await api(app, fx.student).get(feedbackPath(fx)).expect(200);

      expect(feedback.body).toMatchObject({
        autor: { id: fx.tutor.id },
        texto: 'Boa participação.',
        novo: true,
      });
    });

    it('clears the new flag once the student opens the feedback', async () => {
      await api(app, fx.student).get(feedbackPath(fx)).expect(200);

      expect(await feedbackFlags()).toMatchObject({ disponivel: true, novo: false });
    });

    it('marks opened feedback as new again after an edit', async () => {
      await api(app, fx.student).get(feedbackPath(fx)).expect(200);
      await db.query(
        `UPDATE feedback SET texto = 'Feedback revisado.', editado_em = now() + interval '1 second'
         WHERE sessao_id = $1 AND destinatario_id = $2 AND escopo = 'SESSAO';`,
        [fx.sessionId, fx.student.id],
      );

      expect(await feedbackFlags()).toMatchObject({ disponivel: true, novo: true });
    });
  });

  describe('access control', () => {
    it('forbids tutors from reading the self-assessment form', async () => {
      await api(app, fx.tutor).get(assessmentPath(fx)).expect(403);
    });

    it('forbids tutors from reading the student feedback', async () => {
      await api(app, fx.tutor).get(feedbackPath(fx)).expect(403);
    });
  });
});
