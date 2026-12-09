import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase, insertUser, type TestUser } from './helpers/fixtures';

interface ReleaseBody {
  liberada: boolean;
  prazo: string | null;
  enviadas: number;
  esperadas: number;
}
interface ReleasesBody {
  autoavaliacao: ReleaseBody;
  pares: ReleaseBody;
  atualizadoEm: string | null;
  atualizadoPor: string | null;
}
interface ErrorBody {
  message: string;
}

interface ReleaseFixture {
  owner: TestUser;
  outsider: TestUser;
  students: [TestUser, TestUser, TestUser];
  sessionId: string;
  sessionWithoutRollCallId: string;
  problemId: string;
  tableId: string;
}

const future = () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

const seedRollCall = async (db: DataSource, fx: ReleaseFixture) => {
  const statuses = ['PRESENT', 'LATE', 'ABSENT'];
  for (const [index, student] of fx.students.entries()) {
    await db.query(
      `INSERT INTO attendances (session_id, student_id, recorded_by, status)
       VALUES ($1, $2, $3, $4);`,
      [fx.sessionId, student.id, fx.owner.id, statuses[index]],
    );
  }
};

const seedReleaseSession = async (app: INestApplication, db: DataSource) => {
  const owner = await insertUser(app, db, 'owner@uefs.br');
  const outsider = await insertUser(app, db, 'outsider@uefs.br');
  const students: [TestUser, TestUser, TestUser] = [
    await insertUser(app, db, 'student1@discente.uefs.br', UserType.STUDENT),
    await insertUser(app, db, 'student2@discente.uefs.br', UserType.STUDENT),
    await insertUser(app, db, 'student3@discente.uefs.br', UserType.STUDENT),
  ];
  const [room] = await db.query<[{ id: string }]>(
    `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
     VALUES ($1, 'Sala', 'EXA123', 'REL12345', '2026.2', true) RETURNING id;`,
    [owner.id],
  );
  for (const student of students) {
    await db.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2);', [
      room.id,
      student.id,
    ]);
  }
  const [table] = await db.query<[{ id: string }]>(
    "INSERT INTO performance_tables (tutor_id, name, is_default) VALUES ($1, 'Critérios', FALSE) RETURNING id;",
    [owner.id],
  );
  const [problem] = await db.query<[{ id: string }]>(
    `INSERT INTO problems (room_id, title, order_index, created_by)
     VALUES ($1, 'Problema', 1, $2) RETURNING id;`,
    [room.id, owner.id],
  );
  const sessions = await db.query<{ id: string }[]>(
    `INSERT INTO sessions (problem_id, performance_table_id, title, date, order_index, status)
     VALUES ($1, $2, 'Abertura', '2026-10-05', 1, 'agendada'), ($1, $2, 'Fechamento', '2026-10-06', 2, 'agendada')
     RETURNING id;`,
    [problem.id, table.id],
  );
  const fx: ReleaseFixture = {
    owner,
    outsider,
    students,
    sessionId: sessions[0]!.id,
    sessionWithoutRollCallId: sessions[1]!.id,
    problemId: problem.id,
    tableId: table.id,
  };
  await seedRollCall(db, fx);
  return fx;
};

const insertEvaluation = async (
  db: DataSource,
  fx: ReleaseFixture,
  type: 'SELF_ASSESSMENT' | 'PEER_ASSESSMENT',
  evaluator: TestUser,
  evaluated: TestUser,
  submitted = true,
) => {
  await db.query(
    `INSERT INTO evaluations (evaluator_id, student_id, problem_id, session_id,
       performance_table_id, type, status, submitted_at, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $1);`,
    [
      evaluator.id,
      evaluated.id,
      fx.problemId,
      fx.sessionId,
      fx.tableId,
      type,
      submitted ? 'SUBMITTED' : 'DRAFT',
      submitted ? new Date() : null,
    ],
  );
};

const insertTutorEvaluation = async (
  db: DataSource,
  fx: ReleaseFixture,
  student: TestUser,
  submitted = true,
) => {
  await db.query(
    `INSERT INTO session_evaluation_configs
       (session_id, performance_table_id, table_name, created_by)
     VALUES ($1, $2, 'Critérios', $3)
     ON CONFLICT (session_id) DO NOTHING;`,
    [fx.sessionId, fx.tableId, fx.owner.id],
  );
  await db.query(
    `INSERT INTO evaluations
       (evaluator_id, student_id, problem_id, session_id, config_session_id,
        performance_table_id, type, status, submitted_at, session_score,
        calculation_version, created_by)
     VALUES ($1, $2, $3, $4, $4, $5, 'TUTOR_SESSION', $6, $7, $8, $9, $1);`,
    [
      fx.owner.id,
      student.id,
      fx.problemId,
      fx.sessionId,
      fx.tableId,
      submitted ? 'SUBMITTED' : 'DRAFT',
      submitted ? new Date() : null,
      submitted ? 7.5 : null,
      submitted ? 'WEIGHTED_SESSION_FORMULA_V3' : null,
    ],
  );
};

describe('Evaluation releases (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let fx: ReleaseFixture;
  const path = (session = fx.sessionId) => `/sessoes/${session}/liberacoes`;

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
    fx = await seedReleaseSession(app, db);
  }, 30000);

  describe('reading releases', () => {
    it('returns closed releases counting the adherence of attending students', async () => {
      const [first, second] = fx.students;
      await insertEvaluation(db, fx, 'SELF_ASSESSMENT', first, first);
      await insertEvaluation(db, fx, 'PEER_ASSESSMENT', first, second);
      await insertEvaluation(db, fx, 'PEER_ASSESSMENT', second, first, false);

      const response = await api(app, fx.owner).get(path()).expect(200);

      expect(response.body as ReleasesBody).toEqual({
        autoavaliacao: { liberada: false, prazo: null, enviadas: 1, esperadas: 2 },
        pares: { liberada: false, prazo: null, enviadas: 1, esperadas: 2 },
        atualizadoEm: null,
        atualizadoPor: null,
      });
    });

    it('returns not found for an unknown session', async () => {
      await api(app, fx.owner).get(path(randomUUID())).expect(404);
    });
  });

  describe('updating releases', () => {
    it('returns the released evaluation with its deadline', async () => {
      const deadline = future();

      const response = await api(app, fx.owner)
        .put(path(), {
          autoavaliacao: { liberada: true, prazo: deadline },
          pares: { liberada: false, prazo: null },
        })
        .expect(200);

      expect(response.body as ReleasesBody).toMatchObject({
        autoavaliacao: { liberada: true, prazo: deadline },
        pares: { liberada: false, prazo: null },
        atualizadoPor: fx.owner.id,
        atualizadoEm: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/) as string,
      });
    });

    it('persists the released evaluation for later reads', async () => {
      const response = await api(app, fx.owner)
        .put(path(), {
          autoavaliacao: { liberada: true, prazo: future() },
          pares: { liberada: false, prazo: null },
        })
        .expect(200);

      const stored = await api(app, fx.owner).get(path()).expect(200);
      expect(stored.body).toEqual(response.body);
    });

    it('rejects releasing peers while the self assessment is released', async () => {
      await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: true, prazo: null } })
        .expect(200);

      await api(app, fx.owner)
        .put(path(), { pares: { liberada: true, prazo: null } })
        .expect(409);
    });

    it('swaps the release from the self assessment to peers in one update', async () => {
      await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: true, prazo: null } })
        .expect(200);

      const response = await api(app, fx.owner)
        .put(path(), {
          autoavaliacao: { liberada: false, prazo: null },
          pares: { liberada: true, prazo: null },
        })
        .expect(200);

      expect(response.body as ReleasesBody).toMatchObject({
        autoavaliacao: { liberada: false },
        pares: { liberada: true },
      });
    });

    it('preserves submitted evaluations after turning a release off', async () => {
      const [first, second] = fx.students;
      await insertEvaluation(db, fx, 'PEER_ASSESSMENT', first, second);

      await api(app, fx.owner)
        .put(path(), { pares: { liberada: true } })
        .expect(200);

      const response = await api(app, fx.owner)
        .put(path(), { pares: { liberada: false } })
        .expect(200);

      expect((response.body as ReleasesBody).pares).toMatchObject({ liberada: false, enviadas: 1 });
    });
  });

  describe('payload validation', () => {
    it('rejects a deadline in the past', async () => {
      const past = new Date(Date.now() - 60 * 1000).toISOString();

      await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: true, prazo: past } })
        .expect(400);
    });

    it('rejects a body without any release', async () => {
      await api(app, fx.owner).put(path(), {}).expect(400);
    });

    it('rejects an invalid payload', async () => {
      await api(app, fx.owner)
        .put(path(), { pares: { liberada: 'sim', prazo: 'amanhã' } })
        .expect(400);
    });

    it('rejects a release before the roll call is saved', async () => {
      await api(app, fx.owner)
        .put(path(fx.sessionWithoutRollCallId), { pares: { liberada: true } })
        .expect(409);
    });
  });

  describe('access control', () => {
    it('forbids a tutor outside the room', async () => {
      await api(app, fx.outsider).get(path()).expect(403);
      await api(app, fx.outsider)
        .put(path(), { pares: { liberada: true } })
        .expect(403);
    });

    it('forbids students from reading releases', async () => {
      await api(app, fx.students[0]).get(path()).expect(403);
    });
  });

  describe('tutor evaluations already submitted', () => {
    it('rejects releasing self evaluation when tutor already submitted evaluations', async () => {
      await insertTutorEvaluation(db, fx, fx.students[0], true);

      const res = await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: true } })
        .expect(409);
      expect((res.body as ErrorBody).message).toBe(
        'A sessão já possui avaliações do tutor submetidas.',
      );
    });

    it('rejects releasing peer evaluation when tutor already submitted evaluations', async () => {
      await insertTutorEvaluation(db, fx, fx.students[0], true);

      const res = await api(app, fx.owner)
        .put(path(), { pares: { liberada: true } })
        .expect(409);
      expect((res.body as ErrorBody).message).toBe(
        'A sessão já possui avaliações do tutor submetidas.',
      );
    });

    it('allows closing releases even when tutor already submitted evaluations', async () => {
      await insertTutorEvaluation(db, fx, fx.students[0], true);

      await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: false }, pares: { liberada: false } })
        .expect(200);
    });

    it('allows releasing evaluations when tutor only saved draft (not submitted)', async () => {
      await insertTutorEvaluation(db, fx, fx.students[0], false);

      await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: true } })
        .expect(200);
    });
  });

  describe('student evaluations already started', () => {
    it('rejects releasing peer evaluation when self evaluation was already submitted', async () => {
      await insertEvaluation(db, fx, 'SELF_ASSESSMENT', fx.students[0], fx.students[0], true);

      const res = await api(app, fx.owner)
        .put(path(), { pares: { liberada: true } })
        .expect(409);
      expect((res.body as ErrorBody).message).toBe('A sessão já possui autoavaliações submetidas.');
    });

    it('rejects releasing self evaluation when peer evaluation was already submitted', async () => {
      await insertEvaluation(db, fx, 'PEER_ASSESSMENT', fx.students[0], fx.students[1], true);

      const res = await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: true } })
        .expect(409);
      expect((res.body as ErrorBody).message).toBe(
        'A sessão já possui avaliações de pares submetidas.',
      );
    });

    it('rejects releasing self evaluation when planning poker was started', async () => {
      await db.query(
        `INSERT INTO poker_sessions (session_id, anonymous, order_mode, created_by, status)
         VALUES ($1, false, 'SEQUENTIAL', $2, 'OPEN');`,
        [fx.sessionId, fx.owner.id],
      );

      const res = await api(app, fx.owner)
        .put(path(), { autoavaliacao: { liberada: true } })
        .expect(409);
      expect((res.body as ErrorBody).message).toBe(
        'Esta sessão já usa o planning poker para a avaliação entre pares. Use um ou outro.',
      );
    });
  });
});
