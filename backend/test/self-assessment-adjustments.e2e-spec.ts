import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase, insertUser, type TestUser } from './helpers/fixtures';

interface AdjustmentBody {
  valorAnterior: number;
  valorNovo: number;
  justificativa: string;
  autor: { id: string; nome: string };
  ajustadoEm: string;
  autorId?: string;
  criadoEm?: string;
}

interface AdjustmentResponseBody {
  alunoId: string;
  notaOriginal: number;
  notaVigente: number;
  ajuste: AdjustmentBody;
}

interface HistoryBody {
  notaOriginal: number | null;
  notaVigente: number | null;
  ajustes: AdjustmentBody[];
}

interface ScenarioUsers {
  tutor: TestUser;
  outsiderTutor: TestUser;
  student: TestUser;
  draftStudent: TestUser;
}

interface Scenario extends ScenarioUsers {
  sessionId: string;
  firstCriterionId: string;
  secondCriterionId: string;
}

interface HistoryTableBody {
  alunos: Array<{
    alunoId: string;
    notaPares: number;
    notaAlunoOriginal: number;
    situacaoAjuste: string;
    origem: string;
  }>;
}

const justificativa = 'Nota revisada após conversa com o aluno.';

const items = (s: Scenario, first: number, second: number) => [
  { criterioId: s.firstCriterionId, nota: first },
  { criterioId: s.secondCriterionId, nota: second },
];

const seedUsers = async (app: INestApplication, db: DataSource): Promise<ScenarioUsers> => ({
  tutor: await insertUser(app, db, 'adjust-tutor@uefs.br'),
  outsiderTutor: await insertUser(app, db, 'adjust-outsider@uefs.br'),
  student: await insertUser(app, db, 'adjust-student@discente.uefs.br', UserType.STUDENT),
  draftStudent: await insertUser(app, db, 'adjust-draft@discente.uefs.br', UserType.STUDENT),
});

const seedRoom = async (db: DataSource, users: ScenarioUsers) => {
  const [room] = await db.query<[{ id: string }]>(
    `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
     VALUES ($1, 'Sala de ajustes', 'EXA123', 'ADJS1234', '2026.2', true) RETURNING id;`,
    [users.tutor.id],
  );
  await db.query('INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);', [
    room.id,
    users.tutor.id,
  ]);
  await db.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2), ($1, $3);', [
    room.id,
    users.student.id,
    users.draftStudent.id,
  ]);
  const [table] = await db.query<[{ id: string }]>(
    `INSERT INTO performance_tables (tutor_id, name, is_default)
     VALUES ($1, 'Tabela de ajustes', FALSE) RETURNING id;`,
    [users.tutor.id],
  );
  const criteria = await db.query<{ id: string }[]>(
    `INSERT INTO performance_criteria (performance_table_id, name, order_index, weight)
     VALUES ($1, 'Participação', 1, 1), ($1, 'Autonomia', 2, 3) RETURNING id;`,
    [table.id],
  );
  return {
    roomId: room.id,
    tableId: table.id,
    firstCriterionId: criteria[0]!.id,
    secondCriterionId: criteria[1]!.id,
  };
};

const seedScenario = async (app: INestApplication, db: DataSource): Promise<Scenario> => {
  const users = await seedUsers(app, db);
  const room = await seedRoom(db, users);
  const [problem] = await db.query<[{ id: string }]>(
    `INSERT INTO problems (room_id, title, order_index, created_by)
     VALUES ($1, 'Problema da sessão', 1, $2) RETURNING id;`,
    [room.roomId, users.tutor.id],
  );
  const [session] = await db.query<[{ id: string }]>(
    `INSERT INTO sessions (
       problem_id, performance_table_id, title, date, order_index, status,
       self_eval_released, self_eval_deadline
     ) VALUES ($1, $2, 'Sessão avaliada', '2026-10-05', 1, 'agendada', true, '2099-10-05')
     RETURNING id;`,
    [problem.id, room.tableId],
  );
  await db.query(
    `INSERT INTO attendances (session_id, student_id, recorded_by, status)
     VALUES ($1, $2, $3, 'PRESENT'), ($1, $4, $3, 'PRESENT');`,
    [session.id, users.student.id, users.tutor.id, users.draftStudent.id],
  );
  return {
    ...users,
    sessionId: session.id,
    firstCriterionId: room.firstCriterionId,
    secondCriterionId: room.secondCriterionId,
  };
};

describe('Self-assessment adjustments (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let s: Scenario;

  const adjustmentsPath = (studentId = s.student.id) =>
    `/sessoes/${s.sessionId}/autoavaliacoes/${studentId}/ajustes`;
  const selfAssessmentPath = () => `/sessoes/${s.sessionId}/autoavaliacao`;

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
    s = await seedScenario(app, db);
    await api(app, s.student)
      .put(selfAssessmentPath(), { itens: items(s, 7, 9), enviar: true })
      .expect(200);
  });

  describe('recording self-assessment adjustments', () => {
    it('records the adjustment while keeping the original score', async () => {
      const first = await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 9.25, justificativa: `  ${justificativa}  ` })
        .expect(200);
      expect(first.body as AdjustmentResponseBody).toMatchObject({
        alunoId: s.student.id,
        notaOriginal: 8.5,
        notaVigente: 9.25,
        ajuste: {
          valorAnterior: 8.5,
          valorNovo: 9.25,
          justificativa,
          autorId: s.tutor.id,
          autor: { id: s.tutor.id, nome: 'Usuário de Teste' },
        },
      });
    });

    it('lists the adjustment history latest first', async () => {
      await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 9.25, justificativa: `  ${justificativa}  ` })
        .expect(200);
      await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 6, justificativa: 'Segunda revisão da nota.' })
        .expect(200);

      const history = await api(app, s.tutor).get(adjustmentsPath()).expect(200);
      const body = history.body as HistoryBody;
      expect({
        notaOriginal: body.notaOriginal,
        notaVigente: body.notaVigente,
        ajustes: body.ajustes.map(({ valorAnterior, valorNovo }) => [valorAnterior, valorNovo]),
      }).toEqual({
        notaOriginal: 8.5,
        notaVigente: 6,
        ajustes: [
          [9.25, 6],
          [8.5, 9.25],
        ],
      });
    });

    it('keeps the stored self-assessment score untouched after adjustments', async () => {
      await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 9.25, justificativa })
        .expect(200);
      await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 6, justificativa: 'Segunda revisão da nota.' })
        .expect(200);

      const [evaluation] = await db.query<[{ session_score: string }]>(
        `SELECT session_score FROM evaluations
          WHERE session_id = $1 AND student_id = $2 AND type = 'SELF_ASSESSMENT';`,
        [s.sessionId, s.student.id],
      );
      expect(Number(evaluation.session_score)).toBe(8.5);
    });
  });

  describe('adjustment validation', () => {
    it('rejects a score equal to the current one', async () => {
      await api(app, s.tutor).post(adjustmentsPath(), { novaNota: 8.5, justificativa }).expect(422);
    });

    it('rejects a justification shorter than the minimum length', async () => {
      await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 9, justificativa: '   curta   ' })
        .expect(422);
    });

    it('rejects a justification longer than 500 characters', async () => {
      await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 9, justificativa: 'a'.repeat(501) })
        .expect(422);
    });

    it('rejects repeating the score set by the previous adjustment', async () => {
      await api(app, s.tutor).post(adjustmentsPath(), { novaNota: 9, justificativa }).expect(200);
      await api(app, s.tutor).post(adjustmentsPath(), { novaNota: 9, justificativa }).expect(422);
    });

    it.each([10.5, -1, 8.756, '9'])('rejects the malformed score %j', async (novaNota) => {
      await api(app, s.tutor).post(adjustmentsPath(), { novaNota, justificativa }).expect(400);
    });

    it('answers 404 for a student without a self-assessment', async () => {
      await api(app, s.tutor)
        .post(adjustmentsPath(s.draftStudent.id), { novaNota: 9, justificativa })
        .expect(404);
      await api(app, s.tutor).get(adjustmentsPath(s.draftStudent.id)).expect(404);
    });

    it('refuses to adjust a self-assessment that was not submitted', async () => {
      await api(app, s.draftStudent)
        .put(selfAssessmentPath(), { itens: items(s, 5, 6), enviar: false })
        .expect(200);
      await api(app, s.tutor)
        .post(adjustmentsPath(s.draftStudent.id), { novaNota: 9, justificativa })
        .expect(409);
      const draft = await api(app, s.tutor).get(adjustmentsPath(s.draftStudent.id)).expect(200);
      expect(draft.body as HistoryBody).toEqual({
        notaOriginal: null,
        notaVigente: null,
        ajustes: [],
      });
    });

    it('answers 400 for an invalid tipo on every adjustment endpoint', async () => {
      await api(app, s.tutor)
        .post(adjustmentsPath(), { novaNota: 9, justificativa, tipo: 'XYZ' })
        .expect(400);

      await api(app, s.tutor).get(`${adjustmentsPath()}?tipo=XYZ`).expect(400);
    });
  });

  describe('adjustment access', () => {
    it('restricts adjustments to tutors linked to the room', async () => {
      await api(app, s.student).post(adjustmentsPath(), { novaNota: 9, justificativa }).expect(403);
      await api(app, s.student).get(adjustmentsPath()).expect(403);
      await api(app, s.outsiderTutor)
        .post(adjustmentsPath(), { novaNota: 9, justificativa })
        .expect(403);
      await api(app).get(adjustmentsPath()).expect(401);
    });

    it('requires exactly one adjustment target in the database', async () => {
      await expect(
        db.query(
          `INSERT INTO grade_adjustments (previous_value, new_value, justification, created_by)
           VALUES (7, 8, $1, $2);`,
          [justificativa, s.tutor.id],
        ),
      ).rejects.toThrow(/ck_grade_adjustments_target/);
    });
  });

  describe('peer assessment adjustments', () => {
    const peerPath = () => adjustmentsPath(s.draftStudent.id);

    const adjustPeer = (novaNota: number, text = justificativa) =>
      api(app, s.tutor).post(peerPath(), { novaNota, justificativa: text, tipo: 'PARES' });

    const closeRelease = () =>
      db.query('UPDATE sessions SET peer_eval_released = false WHERE id = $1;', [s.sessionId]);

    const adjustAgainAfterClosing = async () => {
      await adjustPeer(8.5).expect(200);
      await closeRelease();
      return adjustPeer(9.0, 'Segunda revisão pós fechamento').expect(200);
    };

    const peerRow = async () =>
      (
        (await api(app, s.tutor).get(`/sessoes/${s.sessionId}/historico-avaliacoes`).expect(200))
          .body as HistoryTableBody
      ).alunos.find((row) => row.alunoId === s.draftStudent.id);

    beforeEach(async () => {
      await db.query(
        `INSERT INTO evaluations (evaluator_id, student_id, problem_id, session_id, performance_table_id, type, status, submitted_at, session_score, created_by)
         VALUES ($1, $2, (SELECT problem_id FROM sessions WHERE id = $3), $3, (SELECT performance_table_id FROM sessions WHERE id = $3), 'PEER_ASSESSMENT', 'SUBMITTED', NOW(), 7.55, $1);`,
        [s.student.id, s.draftStudent.id, s.sessionId],
      );
      await db.query('UPDATE sessions SET peer_eval_released = true WHERE id = $1;', [s.sessionId]);
    });

    it('blocks students from adjusting peer scores while the release is open', async () => {
      await api(app, s.student)
        .post(peerPath(), { novaNota: 8.5, justificativa, tipo: 'PARES' })
        .expect(403);
    });

    it('accepts a tutor peer adjustment while the release is open', async () => {
      const adjusted = await adjustPeer(8.5).expect(200);
      expect(adjusted.body as AdjustmentResponseBody).toMatchObject({
        alunoId: s.draftStudent.id,
        notaOriginal: 7.6,
        notaVigente: 8.5,
        ajuste: { valorAnterior: 7.6, valorNovo: 8.5 },
      });
    });

    it('reports the open release peer adjustment in the adjustment history', async () => {
      await adjustPeer(8.5).expect(200);
      const history = await api(app, s.tutor).get(`${peerPath()}?tipo=PARES`).expect(200);
      expect(history.body as HistoryBody).toMatchObject({ notaOriginal: 7.6, notaVigente: 8.5 });
    });

    it('flags the adjusted peer score in the evaluation history table', async () => {
      await adjustPeer(8.5).expect(200);
      expect(await peerRow()).toMatchObject({
        alunoId: s.draftStudent.id,
        notaPares: 8.5,
        notaAlunoOriginal: 7.6,
        situacaoAjuste: 'AJUSTADA',
      });
    });

    it('accepts a further tutor peer adjustment after the release closes', async () => {
      const adjusted = await adjustAgainAfterClosing();
      expect(adjusted.body as AdjustmentResponseBody).toMatchObject({
        alunoId: s.draftStudent.id,
        notaOriginal: 7.6,
        notaVigente: 9.0,
        ajuste: { valorAnterior: 8.5, valorNovo: 9.0 },
      });
    });

    it('keeps the original peer score immutable in the history after the release closes', async () => {
      await adjustAgainAfterClosing();
      const history = await api(app, s.tutor).get(`${peerPath()}?tipo=PARES`).expect(200);
      expect(history.body as HistoryBody).toMatchObject({ notaOriginal: 7.6, notaVigente: 9.0 });
    });

    it('shows the latest peer score with its origin in the evaluation history table', async () => {
      await adjustAgainAfterClosing();
      expect(await peerRow()).toMatchObject({
        notaAlunoOriginal: 7.6,
        notaPares: 9.0,
        origem: 'PARES',
      });
    });
  });
});
