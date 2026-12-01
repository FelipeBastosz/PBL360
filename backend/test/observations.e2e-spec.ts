import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { createTestApp } from './helpers/create-test-app';
import {
  api,
  cleanDatabase,
  insertDefaultPerformanceTable,
  insertUser,
  type TestUser,
} from './helpers/fixtures';
import { anyUuid } from './helpers/matchers';
import { anyIsoTimestamp } from './helpers/b03-matchers';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

interface ObservationBody {
  id: string;
  marcacoes: { id: string; nome: string }[];
  texto: string | null;
  criadaEm: string;
}

interface ObservationFixture {
  tutor: TestUser;
  outsider: TestUser;
  student: TestUser;
  otherStudent: TestUser;
  sessionId: string;
  tags: { predefined: string; own: string; others: string; inactive: string };
}

const insertTag = async (
  database: DataSource,
  name: string,
  tutorId: string | null,
  active = true,
): Promise<string> => {
  const [row] = await database.query<[{ id: string }]>(
    'INSERT INTO behavior_tags (name, tutor_id, active) VALUES ($1, $2, $3) RETURNING id;',
    [name, tutorId, active],
  );
  return row.id;
};

const countObservations = async (database: DataSource): Promise<number> => {
  const [row] = await database.query<[{ count: string }]>('SELECT count(*) FROM observations;');
  return Number(row.count);
};

const seedObservationFixture = async (
  app: INestApplication,
  database: DataSource,
): Promise<ObservationFixture> => {
  const tutor = await insertUser(app, database, 'tutor@uefs.br');
  const outsider = await insertUser(app, database, 'outsider@uefs.br');
  const student = await insertUser(app, database, '20260001@discente.uefs.br', UserType.STUDENT);
  const otherStudent = await insertUser(
    app,
    database,
    '20260002@discente.uefs.br',
    UserType.STUDENT,
  );
  const [room] = await database.query<[{ id: string }]>(
    `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
     VALUES ($1, 'Sala de Teste', 'EXA123', 'ROOM1234', '2026.2', true) RETURNING id;`,
    [tutor.id],
  );
  await insertDefaultPerformanceTable(database, tutor.id);
  await database.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2);', [
    room.id,
    student.id,
  ]);
  const [problem] = await database.query<[{ id: string }]>(
    `INSERT INTO problems (room_id, title, description, order_index, created_by)
     VALUES ($1, 'Problema 1', 'Descrição', 1, $2) RETURNING id;`,
    [room.id, tutor.id],
  );
  const [session] = await database.query<[{ id: string }]>(
    `INSERT INTO sessions (problem_id, title, date, order_index, status)
     VALUES ($1, 'Sessão 1', '2026-10-15', 1, 'agendada') RETURNING id;`,
    [problem.id],
  );
  const tags = {
    predefined: await insertTag(database, 'Atraso', null),
    own: await insertTag(database, 'Liderou o grupo', tutor.id),
    others: await insertTag(database, 'Do outro professor', outsider.id),
    inactive: await insertTag(database, 'Antiga', tutor.id, false),
  };
  return { tutor, outsider, student, otherStudent, sessionId: session.id, tags };
};

describe('Observations (e2e)', () => {
  let app: INestApplication;
  let database: DataSource;
  let fx: ObservationFixture;

  const path = (studentId = fx.student.id) =>
    `/sessoes/${fx.sessionId}/alunos/${studentId}/observacoes`;

  const register = async (body: object): Promise<ObservationBody> => {
    const response = await api(app, fx.tutor).post(path(), body).expect(201);
    return response.body as ObservationBody;
  };

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    database = testApp.moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await cleanDatabase(database);
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(database);
    fx = await seedObservationFixture(app, database);
  });

  describe('POST /sessoes/:sessaoId/alunos/:alunoId/observacoes', () => {
    it('registers an observation combining predefined with own tags', async () => {
      const body = await register({ marcacaoIds: [fx.tags.own, fx.tags.predefined] });

      expect(body).toEqual({
        id: anyUuid(),
        marcacoes: [
          { id: fx.tags.predefined, nome: 'Atraso' },
          { id: fx.tags.own, nome: 'Liderou o grupo' },
        ],
        texto: null,
        criadaEm: anyIsoTimestamp(),
      });
    });

    it('registers an observation made only of text', async () => {
      const body = await register({ texto: '  Chegou 15 minutos atrasado ' });

      expect(body.texto).toBe('Chegou 15 minutos atrasado');
      expect(body.marcacoes).toEqual([]);
    });

    it('rejects invalid bodies with 400', async () => {
      await api(app, fx.tutor).post(path(), {}).expect(400);
      await api(app, fx.tutor).post(path(), { texto: '   ' }).expect(400);
      await api(app, fx.tutor)
        .post(path(), { texto: 'x'.repeat(1001) })
        .expect(400);
      await api(app, fx.tutor)
        .post(path(), { marcacaoIds: [fx.tags.own, fx.tags.own] })
        .expect(400);
      await api(app, fx.tutor)
        .post(path(), { marcacaoIds: ['abc'] })
        .expect(400);
    });

    it.each([
      ['a tag owned by another tutor', (tags: ObservationFixture['tags']) => [tags.others]],
      ['an inactive tag', (tags: ObservationFixture['tags']) => [tags.inactive]],
      ['a missing tag', (tags: ObservationFixture['tags']) => [tags.own, MISSING_ID]],
    ])('rejects %s with 422 without saving the observation', async (_label, pickTags) => {
      await api(app, fx.tutor)
        .post(path(), { marcacaoIds: pickTags(fx.tags) })
        .expect(422);

      expect(await countObservations(database)).toBe(0);
    });

    it('rejects a student who is not enrolled in the room with 422', async () => {
      await api(app, fx.tutor)
        .post(path(fx.otherStudent.id), { marcacaoIds: [fx.tags.own] })
        .expect(422);
    });

    it('forbids a tutor without access to the room', async () => {
      await api(app, fx.outsider)
        .post(path(), { marcacaoIds: [fx.tags.predefined] })
        .expect(403);
    });

    it('reports a missing session with 404', async () => {
      await api(app, fx.tutor)
        .post(`/sessoes/${MISSING_ID}/alunos/${fx.student.id}/observacoes`, { texto: 'X' })
        .expect(404);
    });

    it('forbids students from registering observations', async () => {
      await api(app, fx.student).post(path(), { texto: 'X' }).expect(403);
    });

    it('rejects anonymous observation requests', async () => {
      await api(app).post(path(), { texto: 'X' }).expect(401);
    });
  });

  describe('GET /sessoes/:sessaoId/alunos/:alunoId/observacoes', () => {
    it('lists the newest observation first', async () => {
      const first = await register({ marcacaoIds: [fx.tags.predefined, fx.tags.own] });
      const second = await register({ marcacaoIds: [fx.tags.predefined] });
      const third = await register({ texto: 'Só texto' });

      const response = await api(app, fx.tutor).get(path()).expect(200);
      const body = response.body as { observacoes: ObservationBody[] };

      expect(body.observacoes.map((o) => o.id)).toEqual([third.id, second.id, first.id]);
    });

    it('counts how many observations use each tag', async () => {
      await register({ marcacaoIds: [fx.tags.predefined, fx.tags.own] });
      await register({ marcacaoIds: [fx.tags.predefined] });
      await register({ texto: 'Só texto' });

      const response = await api(app, fx.tutor).get(path()).expect(200);
      const body = response.body as { contagem: object };

      expect(body.contagem).toEqual({ [fx.tags.predefined]: 2, [fx.tags.own]: 1 });
    });

    it('returns an empty list for a student without observations', async () => {
      const response = await api(app, fx.tutor).get(path()).expect(200);

      expect(response.body).toEqual({ observacoes: [], contagem: {} });
    });
  });

  describe('PATCH /observacoes/:id', () => {
    it('complements the observation with text while keeping its tags', async () => {
      const created = await register({ marcacaoIds: [fx.tags.own] });

      const response = await api(app, fx.tutor)
        .patch(`/observacoes/${created.id}`, { texto: '  Usou o celular ' })
        .expect(200);

      expect(response.body).toEqual({ ...created, texto: 'Usou o celular' });
    });

    it('rejects a blank complement text', async () => {
      const created = await register({ marcacaoIds: [fx.tags.own] });

      await api(app, fx.tutor).patch(`/observacoes/${created.id}`, { texto: '  ' }).expect(400);
    });

    it('forbids another tutor from complementing the observation', async () => {
      const created = await register({ marcacaoIds: [fx.tags.own] });

      await api(app, fx.outsider).patch(`/observacoes/${created.id}`, { texto: 'X' }).expect(403);
    });

    it('reports a missing observation on complement', async () => {
      await api(app, fx.tutor).patch(`/observacoes/${MISSING_ID}`, { texto: 'X' }).expect(404);
    });
  });

  describe('DELETE /observacoes/:id', () => {
    it('deletes the observation together with its tags', async () => {
      const created = await register({ marcacaoIds: [fx.tags.own, fx.tags.predefined] });

      await api(app, fx.tutor).delete(`/observacoes/${created.id}`).expect(204);

      expect(await countObservations(database)).toBe(0);
      const links = await database.query<unknown[]>('SELECT * FROM observation_tags;');
      expect(links).toEqual([]);
      await api(app, fx.tutor).delete(`/observacoes/${created.id}`).expect(404);
    });

    it('forbids another tutor from deleting the observation', async () => {
      const created = await register({ marcacaoIds: [fx.tags.own] });

      await api(app, fx.outsider).delete(`/observacoes/${created.id}`).expect(403);
      expect(await countObservations(database)).toBe(1);
    });
  });
});
