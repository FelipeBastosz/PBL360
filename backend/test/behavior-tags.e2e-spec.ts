import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase, insertUser, type TestUser } from './helpers/fixtures';
import { anyUuid } from './helpers/matchers';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

interface TagBody {
  id: string;
  nome: string;
  predefinida: boolean;
  ativa: boolean;
}

const createTag = async (app: INestApplication, user: TestUser, nome: string): Promise<TagBody> => {
  const response = await api(app, user).post('/marcacoes', { nome }).expect(201);
  return response.body as TagBody;
};

describe('Behavior tags (e2e)', () => {
  let app: INestApplication;
  let database: DataSource;
  let tutor: TestUser;
  let otherTutor: TestUser;
  let student: TestUser;
  let predefinedId: string;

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
    tutor = await insertUser(app, database, 'tutor@uefs.br');
    otherTutor = await insertUser(app, database, 'other@uefs.br');
    student = await insertUser(app, database, 'aluno@discente.uefs.br', UserType.STUDENT);
    const [row] = await database.query<[{ id: string }]>(
      "INSERT INTO behavior_tags (name) VALUES ('Atraso') RETURNING id;",
    );
    predefinedId = row.id;
  });

  describe('GET /marcacoes', () => {
    it('lists only predefined tags plus the active tags owned by the tutor', async () => {
      const own = await createTag(app, tutor, 'Liderou o grupo');
      const removed = await createTag(app, tutor, 'Antiga');
      await createTag(app, otherTutor, 'Só do outro');
      await api(app, tutor).delete(`/marcacoes/${removed.id}`).expect(204);

      const response = await api(app, tutor).get('/marcacoes').expect(200);

      expect(response.body).toEqual([
        { id: predefinedId, nome: 'Atraso', predefinida: true, ativa: true },
        { id: own.id, nome: 'Liderou o grupo', predefinida: false, ativa: true },
      ]);
    });

    it('forbids students from listing tags', async () => {
      await api(app, student).get('/marcacoes').expect(403);
    });

    it('rejects anonymous listing requests', async () => {
      await api(app).get('/marcacoes').expect(401);
    });
  });

  describe('POST /marcacoes', () => {
    it('creates a custom tag with the trimmed name', async () => {
      const tag = await createTag(app, tutor, '  Liderou o grupo ');

      expect(tag).toEqual({
        id: anyUuid(),
        nome: 'Liderou o grupo',
        predefinida: false,
        ativa: true,
      });
    });

    it('rejects a name the tutor already uses', async () => {
      await createTag(app, tutor, 'Liderou o grupo');

      await api(app, tutor).post('/marcacoes', { nome: 'Liderou o grupo' }).expect(409);
    });

    it('lets another tutor reuse a name taken by a different tutor', async () => {
      await createTag(app, tutor, 'Liderou o grupo');

      await api(app, otherTutor).post('/marcacoes', { nome: 'Liderou o grupo' }).expect(201);
    });

    it.each([
      ['a blank name', { nome: '   ' }],
      ['a name longer than 80 characters', { nome: 'x'.repeat(81) }],
      ['an unexpected tutorId field', { nome: 'Válida', tutorId: MISSING_ID }],
    ])('rejects a payload with %s', async (_label, body) => {
      await api(app, tutor).post('/marcacoes', body).expect(400);
    });
  });

  describe('PUT /marcacoes/:id', () => {
    it('accepts saving an own tag with its current name', async () => {
      const tag = await createTag(app, tutor, 'Liderou');

      const response = await api(app, tutor)
        .put(`/marcacoes/${tag.id}`, { nome: 'Liderou' })
        .expect(200);

      expect((response.body as TagBody).nome).toBe('Liderou');
    });

    it('renames an own tag', async () => {
      const tag = await createTag(app, tutor, 'Liderou');

      const response = await api(app, tutor)
        .put(`/marcacoes/${tag.id}`, { nome: 'Liderou o grupo' })
        .expect(200);

      expect((response.body as TagBody).nome).toBe('Liderou o grupo');
    });

    it('rejects the name of another own tag', async () => {
      await createTag(app, tutor, 'Primeira');
      const second = await createTag(app, tutor, 'Segunda');

      await api(app, tutor).put(`/marcacoes/${second.id}`, { nome: 'Primeira' }).expect(409);
    });

    it('forbids renaming a predefined tag', async () => {
      await api(app, tutor).put(`/marcacoes/${predefinedId}`, { nome: 'X' }).expect(403);
    });

    it("forbids renaming another tutor's tag", async () => {
      const others = await createTag(app, otherTutor, 'Do outro');

      await api(app, tutor).put(`/marcacoes/${others.id}`, { nome: 'X' }).expect(403);
    });

    it('reports a missing tag on rename', async () => {
      await api(app, tutor).put(`/marcacoes/${MISSING_ID}`, { nome: 'X' }).expect(404);
    });

    it('rejects a rename with an invalid id', async () => {
      await api(app, tutor).put('/marcacoes/abc', { nome: 'X' }).expect(400);
    });
  });

  describe('DELETE /marcacoes/:id', () => {
    it('deactivates the tag instead of deleting the row', async () => {
      const tag = await createTag(app, tutor, 'Liderou');

      await api(app, tutor).delete(`/marcacoes/${tag.id}`).expect(204);

      const rows = await database.query<{ active: boolean }[]>(
        'SELECT active FROM behavior_tags WHERE id = $1;',
        [tag.id],
      );
      expect(rows).toEqual([{ active: false }]);
      await api(app, tutor).delete(`/marcacoes/${tag.id}`).expect(404);
    });

    it('forbids deleting a predefined tag', async () => {
      await api(app, tutor).delete(`/marcacoes/${predefinedId}`).expect(403);
    });

    it("forbids deleting another tutor's tag", async () => {
      const others = await createTag(app, otherTutor, 'Do outro');

      await api(app, tutor).delete(`/marcacoes/${others.id}`).expect(403);
    });
  });
});
