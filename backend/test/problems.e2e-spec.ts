import { type INestApplication } from '@nestjs/common';
import { type TestingModule } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { UserType } from '@/users/domain/enums/user-type.enum';
import { createTestApp } from './helpers/create-test-app';
import { acceptCurrentTermForAllUsers, signAccessToken } from './helpers/fixtures';

interface ProblemResponseBody {
  id: string;
  salaId: string;
  titulo: string;
  descricao: string | null;
  ordem: number;
  dataInicio: string | null;
  dataFim: string | null;
  criadoPor: string;
}

interface ErrorResponseBody {
  statusCode: number;
  message: string | string[];
  error: string;
}

const authorizationOf = (token?: string): Record<string, string> =>
  token ? { Authorization: `Bearer ${token}` } : {};

describe('Problems (e2e)', () => {
  let moduleRef: TestingModule;
  let app: INestApplication;
  let dataSource: DataSource;

  let tutor1Id: string;
  let tutor2Id: string;
  let studentId: string;
  let roomId: string;

  let tutor1Token: string;
  let tutor2Token: string;
  let studentToken: string;

  beforeAll(async () => {
    ({ app, moduleRef } = await createTestApp());

    dataSource = moduleRef.get(DataSource);
  });

  const cleanupDb = async () => {
    await dataSource.query(
      'TRUNCATE problem_grades, feedback_revisions, feedback, evaluations, sessions, problems, room_tutors, rooms, performance_criteria, performance_tables, users CASCADE;',
    );
  };

  afterAll(async () => {
    await cleanupDb();
    await app.close();
  });

  beforeEach(async () => {
    await cleanupDb();

    const [tutor1] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (name, email, password_hash, type, active)
       VALUES ('Carlos Tutor', 'carlos@uefs.br', 'hash', '${UserType.TUTOR}', true)
       RETURNING id;`,
    );
    tutor1Id = tutor1.id;

    const [tutor2] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (name, email, password_hash, type, active)
       VALUES ('Maria Tutora', 'maria@uefs.br', 'hash', '${UserType.TUTOR}', true)
       RETURNING id;`,
    );
    tutor2Id = tutor2.id;

    const [student] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (name, email, password_hash, type, active)
       VALUES ('João Aluno', 'joao@discente.uefs.br', 'hash', '${UserType.STUDENT}', true)
       RETURNING id;`,
    );
    studentId = student.id;

    const [room] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
       VALUES ($1, 'Engenharia de Software', 'EXA123', 'ROOM1234', '2026.2', true)
       RETURNING id;`,
      [tutor1Id],
    );
    roomId = room.id;

    await dataSource.query(`INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);`, [
      roomId,
      tutor1Id,
    ]);

    await acceptCurrentTermForAllUsers(dataSource);

    tutor1Token = signAccessToken(app, tutor1Id, 'carlos@uefs.br', UserType.TUTOR);
    tutor2Token = signAccessToken(app, tutor2Id, 'maria@uefs.br', UserType.TUTOR);
    studentToken = signAccessToken(app, studentId, 'joao@discente.uefs.br', UserType.STUDENT);
  });

  const postProblem = (targetRoomId: string, payload: object, token?: string) => {
    const req = request(app.getHttpServer() as Server).post(`/api/salas/${targetRoomId}/problemas`);

    req.set(authorizationOf(token));

    return req.send(payload);
  };

  const updateProblem = (
    targetRoomId: string,
    targetProblemId: string,
    payload: object,
    token?: string,
  ) => {
    const req = request(app.getHttpServer() as Server).put(
      `/api/salas/${targetRoomId}/problemas/${targetProblemId}`,
    );

    req.set(authorizationOf(token));

    return req.send(payload);
  };

  const getProblems = (targetRoomId: string, token?: string) => {
    const req = request(app.getHttpServer() as Server).get(`/api/salas/${targetRoomId}/problemas`);

    req.set(authorizationOf(token));

    return req;
  };

  const getProblemById = (targetRoomId: string, targetProblemId: string, token?: string) => {
    const req = request(app.getHttpServer() as Server).get(
      `/api/salas/${targetRoomId}/problemas/${targetProblemId}`,
    );

    req.set(authorizationOf(token));

    return req;
  };

  const getProblemDeletionImpact = (
    targetRoomId: string,
    targetProblemId: string,
    token?: string,
  ) => {
    const req = request(app.getHttpServer() as Server).get(
      `/api/salas/${targetRoomId}/problemas/${targetProblemId}/impacto-exclusao`,
    );

    req.set(authorizationOf(token));

    return req;
  };

  const deleteProblem = (targetRoomId: string, targetProblemId: string, token?: string) => {
    const req = request(app.getHttpServer() as Server).delete(
      `/api/salas/${targetRoomId}/problemas/${targetProblemId}`,
    );

    req.set(authorizationOf(token));

    return req;
  };

  it('registers a problem successfully with automatically assigned order 1', async () => {
    const response = await postProblem(
      roomId,
      {
        titulo: 'Problema 1 - Primeiros Socorros',
        descricao: 'Descrição detalhada do caso clínico.',
        dataInicio: '01-03-2026',
        dataFim: '15-03-2026',
      },
      tutor1Token,
    ).expect(201);

    const body = response.body as ProblemResponseBody;
    expect(body.id).toBeDefined();
    expect(body.salaId).toBe(roomId);
    expect(body.titulo).toBe('Problema 1 - Primeiros Socorros');
    expect(body.descricao).toBe('Descrição detalhada do caso clínico.');
    expect(body.ordem).toBe(1);
    expect(body.criadoPor).toBe(tutor1Id);
    expect(body.dataInicio).toBe('01-03-2026');
    expect(body.dataFim).toBe('15-03-2026');
  });

  it('rejects dates with a time component', async () => {
    const body = (
      await postProblem(
        roomId,
        { titulo: 'P', dataInicio: '01-03-2026T00:00:00.000Z' },
        tutor1Token,
      ).expect(400)
    ).body as ErrorResponseBody;

    expect(body.message).toContain(
      'A data de início deve estar no formato DD-MM-AAAA e ser válida.',
    );
  });

  it('rejects an end date before the start date', async () => {
    const body = (
      await postProblem(
        roomId,
        { titulo: 'P', dataInicio: '15-03-2026', dataFim: '01-03-2026' },
        tutor1Token,
      ).expect(400)
    ).body as ErrorResponseBody;

    expect(body.message).toContain('A data de término não pode ser anterior à data de início.');
  });

  it('does not accept problems in a deleted room', async () => {
    await dataSource.query('UPDATE rooms SET deleted_at = now() WHERE id = $1;', [roomId]);

    await postProblem(roomId, { titulo: 'P' }, tutor1Token).expect(404);
  });

  it('increments the order automatically for sequential problem creations', async () => {
    const res1 = await postProblem(roomId, { titulo: 'Problema 1' }, tutor1Token).expect(201);
    const res2 = await postProblem(roomId, { titulo: 'Problema 2' }, tutor1Token).expect(201);
    const res3 = await postProblem(roomId, { titulo: 'Problema 3' }, tutor1Token).expect(201);

    const body1 = res1.body as ProblemResponseBody;
    const body2 = res2.body as ProblemResponseBody;
    const body3 = res3.body as ProblemResponseBody;

    expect(body1.ordem).toBe(1);
    expect(body2.ordem).toBe(2);
    expect(body3.ordem).toBe(3);
  });

  it('prevents race conditions and assigns unique order indices on concurrent requests', async () => {
    const requests = [
      postProblem(roomId, { titulo: 'Concorrente A' }, tutor1Token),
      postProblem(roomId, { titulo: 'Concorrente B' }, tutor1Token),
      postProblem(roomId, { titulo: 'Concorrente C' }, tutor1Token),
    ];

    const responses = await Promise.all(requests);
    const orderIndices = responses.map((res) => {
      expect(res.status).toBe(201);
      const body = res.body as ProblemResponseBody;
      return body.ordem;
    });

    const uniqueIndices = new Set(orderIndices);
    expect(uniqueIndices.size).toBe(3);
    expect(orderIndices.sort()).toEqual([1, 2, 3]);
  });

  it('returns 400 Bad Request when title is missing or empty', async () => {
    const response = await postProblem(roomId, { titulo: '' }, tutor1Token).expect(400);

    const body = response.body as ErrorResponseBody;
    expect(body.message).toEqual(expect.arrayContaining(['O título do problema é obrigatório.']));
  });

  it('returns 400 Bad Request when title exceeds 120 characters', async () => {
    const response = await postProblem(roomId, { titulo: 'a'.repeat(121) }, tutor1Token).expect(
      400,
    );

    const body = response.body as ErrorResponseBody;
    expect(body.message).toEqual(
      expect.arrayContaining(['O título do problema deve ter no máximo 120 caracteres.']),
    );
  });

  it('returns 404 Not Found when room does not exist (Problems (e2e))', async () => {
    const nonExistentRoomId = '00000000-0000-0000-0000-000000000000';
    const response = await postProblem(
      nonExistentRoomId,
      { titulo: 'Problema sem sala' },
      tutor1Token,
    ).expect(404);

    const body = response.body as ErrorResponseBody;
    expect(body.message).toBe('Sala não encontrada.');
  });

  it('returns 403 Forbidden when tutor has no permission in the room (Problems (e2e))', async () => {
    const response = await postProblem(
      roomId,
      { titulo: 'Problema por outro professor' },
      tutor2Token,
    ).expect(403);

    const body = response.body as ErrorResponseBody;
    expect(body.message).toBe('Você não tem permissão para acessar ou modificar esta sala.');
  });

  it('returns 403 Forbidden when a student attempts to create a problem', async () => {
    await postProblem(roomId, { titulo: 'Tentativa de Aluno' }, studentToken).expect(403);
  });

  it('returns 401 Unauthorized when request lacks authorization token (Problems (e2e))', async () => {
    await postProblem(roomId, { titulo: 'Sem Token' }).expect(401);
  });

  describe('GET /api/salas/:roomId/problemas', () => {
    it('returns 401 Unauthorized when request lacks authorization token (GET /api/salas/:roomId/problemas)', async () => {
      await getProblems(roomId).expect(401);
    });

    it('returns 403 Forbidden when a student is not enrolled in the room', async () => {
      const response = await getProblems(roomId, studentToken).expect(403);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Você não participa desta sala.');
    });

    it('returns 200 OK with problems when a student is enrolled in the room', async () => {
      await dataSource.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2);', [
        roomId,
        studentId,
      ]);
      await postProblem(roomId, { titulo: 'Problema Para Aluno' }, tutor1Token).expect(201);

      const response = await getProblems(roomId, studentToken).expect(200);
      const body = response.body as ProblemResponseBody[];

      expect(body).toHaveLength(1);
      expect(body[0]?.titulo).toBe('Problema Para Aluno');
      expect(body[0]?.ordem).toBe(1);
    });

    it('returns 403 Forbidden when tutor has no permission in the room (GET /api/salas/:roomId/problemas)', async () => {
      const response = await getProblems(roomId, tutor2Token).expect(403);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Você não tem permissão para acessar ou modificar esta sala.');
    });

    it('returns 404 Not Found when room does not exist (GET /api/salas/:roomId/problemas)', async () => {
      const nonExistentRoomId = '00000000-0000-0000-0000-000000000000';
      const response = await getProblems(nonExistentRoomId, tutor1Token).expect(404);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Sala não encontrada.');
    });

    it('returns 200 OK with empty array when room has no problems', async () => {
      const response = await getProblems(roomId, tutor1Token).expect(200);
      expect(response.body).toEqual([]);
    });

    it('returns 200 OK with problems ordered by creation', async () => {
      await postProblem(roomId, { titulo: 'Problema Alfa' }, tutor1Token).expect(201);
      await postProblem(roomId, { titulo: 'Problema Beta' }, tutor1Token).expect(201);
      await postProblem(roomId, { titulo: 'Problema Gama' }, tutor1Token).expect(201);

      const response = await getProblems(roomId, tutor1Token).expect(200);
      const body = response.body as ProblemResponseBody[];

      expect(body).toHaveLength(3);
      expect(body[0]?.titulo).toBe('Problema Alfa');
      expect(body[0]?.ordem).toBe(1);
      expect(body[1]?.titulo).toBe('Problema Beta');
      expect(body[1]?.ordem).toBe(2);
      expect(body[2]?.titulo).toBe('Problema Gama');
      expect(body[2]?.ordem).toBe(3);
    });
  });

  describe('GET /api/salas/:roomId/problemas/:problemId', () => {
    it('returns 401 Unauthorized when request lacks authorization token (GET /api/salas/:roomId/problemas/:problemId)', async () => {
      const nonExistentProblemId = '00000000-0000-0000-0000-000000000000';
      await getProblemById(roomId, nonExistentProblemId).expect(401);
    });

    it('returns 403 Forbidden when a student attempts to get a problem', async () => {
      const nonExistentProblemId = '00000000-0000-0000-0000-000000000000';
      await getProblemById(roomId, nonExistentProblemId, studentToken).expect(403);
    });

    it('returns 403 Forbidden when tutor has no permission in the room (GET /api/salas/:roomId/problemas/:problemId)', async () => {
      const nonExistentProblemId = '00000000-0000-0000-0000-000000000000';
      const response = await getProblemById(roomId, nonExistentProblemId, tutor2Token).expect(403);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Você não tem permissão para acessar ou modificar esta sala.');
    });

    it('returns 404 Not Found when room does not exist (GET /api/salas/:roomId/problemas/:problemId)', async () => {
      const nonExistentRoomId = '00000000-0000-0000-0000-000000000000';
      const nonExistentProblemId = '00000000-0000-0000-0000-000000000000';
      const response = await getProblemById(
        nonExistentRoomId,
        nonExistentProblemId,
        tutor1Token,
      ).expect(404);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Sala não encontrada.');
    });

    it('returns 404 Not Found when problem does not exist (GET /api/salas/:roomId/problemas/:problemId)', async () => {
      const nonExistentProblemId = '00000000-0000-0000-0000-000000000000';
      const response = await getProblemById(roomId, nonExistentProblemId, tutor1Token).expect(404);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Problema não encontrado.');
    });

    it('returns 404 Not Found when problem exists but belongs to a different room', async () => {
      const [otherRoom] = await dataSource.query<[{ id: string }]>(
        `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
         VALUES ($1, 'Outra Sala', 'EXA999', 'ROOM9999', '2026.2', true)
         RETURNING id;`,
        [tutor1Id],
      );
      await dataSource.query(`INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);`, [
        otherRoom.id,
        tutor1Id,
      ]);

      const res = await postProblem(
        otherRoom.id,
        { titulo: 'Problema de Outra Sala' },
        tutor1Token,
      ).expect(201);
      const problemOfOtherRoom = res.body as ProblemResponseBody;

      const response = await getProblemById(roomId, problemOfOtherRoom.id, tutor1Token).expect(404);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Problema não encontrado.');
    });

    it('returns 200 OK with problem details when problem belongs to the room', async () => {
      const res = await postProblem(
        roomId,
        {
          titulo: 'Problema Específico',
          descricao: 'Descrição detalhada do caso clínico.',
          dataInicio: '01-03-2026',
          dataFim: '15-03-2026',
        },
        tutor1Token,
      ).expect(201);
      const created = res.body as ProblemResponseBody;

      const response = await getProblemById(roomId, created.id, tutor1Token).expect(200);
      const body = response.body as ProblemResponseBody;

      expect(body.id).toBe(created.id);
      expect(body.salaId).toBe(roomId);
      expect(body.titulo).toBe('Problema Específico');
      expect(body.descricao).toBe('Descrição detalhada do caso clínico.');
      expect(body.ordem).toBe(1);
      expect(body.criadoPor).toBe(tutor1Id);
    });
  });

  describe('PUT /api/salas/:roomId/problemas/:problemId', () => {
    it('returns 401 Unauthorized when request lacks an access token', async () => {
      await updateProblem(roomId, '00000000-0000-0000-0000-000000000000', {
        title: 'Novo título',
      }).expect(401);
    });

    it('returns 403 Forbidden when a student attempts to update a problem', async () => {
      await updateProblem(
        roomId,
        '00000000-0000-0000-0000-000000000000',
        { title: 'Novo título' },
        studentToken,
      ).expect(403);
    });

    it('returns 403 Forbidden when tutor has no access to the room (PUT /api/salas/:roomId/problemas/:problemId)', async () => {
      const created = (
        await postProblem(roomId, { titulo: 'Título original' }, tutor1Token).expect(201)
      ).body as ProblemResponseBody;

      await updateProblem(roomId, created.id, { title: 'Alteração indevida' }, tutor2Token).expect(
        403,
      );

      const response = (await getProblemById(roomId, created.id, tutor1Token).expect(200))
        .body as ProblemResponseBody;
      expect(response.titulo).toBe('Título original');
    });

    it('returns 404 when the problem belongs to a different room', async () => {
      const [otherRoom] = await dataSource.query<[{ id: string }]>(
        `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
         VALUES ($1, 'Outra Sala', 'EXA999', 'ROOM9999', '2026.2', true)
         RETURNING id;`,
        [tutor1Id],
      );
      const created = (
        await postProblem(roomId, { titulo: 'Título original' }, tutor1Token).expect(201)
      ).body as ProblemResponseBody;

      await updateProblem(
        otherRoom.id,
        created.id,
        { title: 'Alteração indevida' },
        tutor1Token,
      ).expect(404);

      const response = (await getProblemById(roomId, created.id, tutor1Token).expect(200))
        .body as ProblemResponseBody;
      expect(response.titulo).toBe('Título original');
    });

    it('allows a tutor linked to the room to update the problem', async () => {
      const created = (
        await postProblem(roomId, { titulo: 'Título original' }, tutor1Token).expect(201)
      ).body as ProblemResponseBody;
      await dataSource.query(`INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);`, [
        roomId,
        tutor2Id,
      ]);

      await updateProblem(roomId, created.id, { title: 'Título atualizado' }, tutor2Token).expect(
        200,
      );

      const response = (await getProblemById(roomId, created.id, tutor1Token).expect(200))
        .body as ProblemResponseBody;
      expect(response.titulo).toBe('Título atualizado');
    });

    it('rejects a title longer than the database column limit', async () => {
      const created = (
        await postProblem(roomId, { titulo: 'Título original' }, tutor1Token).expect(201)
      ).body as ProblemResponseBody;

      await updateProblem(roomId, created.id, { title: 'a'.repeat(121) }, tutor1Token).expect(400);
    });

    it('updates the problem title for a tutor with room access', async () => {
      const created = (
        await postProblem(roomId, { titulo: 'Título original' }, tutor1Token).expect(201)
      ).body as ProblemResponseBody;

      await updateProblem(roomId, created.id, { title: 'Título atualizado' }, tutor1Token).expect(
        200,
      );

      const response = (await getProblemById(roomId, created.id, tutor1Token).expect(200))
        .body as ProblemResponseBody;
      expect(response.titulo).toBe('Título atualizado');
    });
  });

  describe('GET /api/salas/:roomId/problemas/:problemId/impacto-exclusao', () => {
    it('returns 401 Unauthorized when request lacks a JWT (GET /api/salas/:roomId/problemas/:problemId/impacto-exclusao)', async () => {
      await getProblemDeletionImpact(roomId, '00000000-0000-0000-0000-000000000000').expect(401);
    });

    it('returns 403 Forbidden when tutor has no access to the room (GET /api/salas/:roomId/problemas/:problemId/impacto-exclusao)', async () => {
      const res = await postProblem(
        roomId,
        { titulo: 'Problema Para Impacto' },
        tutor1Token,
      ).expect(201);
      const created = res.body as ProblemResponseBody;

      const response = await getProblemDeletionImpact(roomId, created.id, tutor2Token).expect(403);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Você não tem permissão para acessar ou modificar esta sala.');
    });

    it('returns 404 Not Found when problem does not exist in room', async () => {
      const response = await getProblemDeletionImpact(
        roomId,
        '00000000-0000-0000-0000-000000000000',
        tutor1Token,
      ).expect(404);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Problema não encontrado.');
    });

    it('returns 200 OK with zero counts in the definitive response format', async () => {
      const res = await postProblem(
        roomId,
        { titulo: 'Problema Com Impacto Zero' },
        tutor1Token,
      ).expect(201);
      const created = res.body as ProblemResponseBody;

      const response = await getProblemDeletionImpact(roomId, created.id, tutor1Token).expect(200);
      expect(response.body).toEqual({
        sessoes: 0,
        notas: 0,
        feedbacks: 0,
        avaliacoes: 0,
        entregas: 0,
        anexosGerais: 0,
      });
    });

    it('returns 200 OK with real counts when problem has dependent records', async () => {
      const res = await postProblem(
        roomId,
        { titulo: 'Problema Com Várias Dependências' },
        tutor1Token,
      ).expect(201);
      const created = res.body as ProblemResponseBody;

      const [table] = await dataSource.query<[{ id: string }]>(
        `INSERT INTO performance_tables (tutor_id, name, is_default)
         VALUES ($1, 'Critérios de Avaliação', false)
         RETURNING id;`,
        [tutor1Id],
      );

      const [session] = await dataSource.query<[{ id: string }]>(
        `INSERT INTO sessions (problem_id, performance_table_id, title, date, order_index)
         VALUES ($1, $2, 'Sessão 1', '2026-03-01', 1)
         RETURNING id;`,
        [created.id, table.id],
      );

      await dataSource.query(
        `INSERT INTO evaluations (evaluator_id, student_id, problem_id, session_id, performance_table_id, type, status, submitted_at, session_score, created_by)
         VALUES ($1, $2, $3, $4, $5, 'SELF_ASSESSMENT', 'SUBMITTED', now(), 8.5, $1);`,
        [studentId, studentId, created.id, session.id, table.id],
      );

      await dataSource.query(
        `INSERT INTO feedback (autor_id, problema_id, destinatario_id, escopo, texto)
         VALUES ($1, $2, $3, 'PROBLEMA', 'Bom trabalho');`,
        [tutor1Id, created.id, studentId],
      );

      await dataSource.query(
        `INSERT INTO problem_grades (problem_id, student_id, grade, formula_version)
         VALUES ($1, $2, 9.0, 1);`,
        [created.id, studentId],
      );

      const response = await getProblemDeletionImpact(roomId, created.id, tutor1Token).expect(200);
      expect(response.body).toEqual({
        sessoes: 1,
        notas: 1,
        feedbacks: 1,
        avaliacoes: 1,
        entregas: 0,
        anexosGerais: 0,
      });
    });
  });

  describe('DELETE /api/salas/:roomId/problemas/:problemId', () => {
    it('returns 401 Unauthorized when request lacks a JWT (DELETE /api/salas/:roomId/problemas/:problemId)', async () => {
      await deleteProblem(roomId, '00000000-0000-0000-0000-000000000000').expect(401);
    });

    it('returns 403 Forbidden when tutor is associated but not the room owner', async () => {
      await dataSource.query(`INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);`, [
        roomId,
        tutor2Id,
      ]);
      const res = await postProblem(
        roomId,
        { titulo: 'Problema Criado Pelo Dono' },
        tutor1Token,
      ).expect(201);
      const created = res.body as ProblemResponseBody;

      // tutor2 tenta excluir mas não é o dono responsável
      const response = await deleteProblem(roomId, created.id, tutor2Token).expect(403);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Apenas o professor responsável pode realizar esta ação.');
    });

    it('returns 404 Not Found when problem does not exist (DELETE /api/salas/:roomId/problemas/:problemId)', async () => {
      const response = await deleteProblem(
        roomId,
        '00000000-0000-0000-0000-000000000000',
        tutor1Token,
      ).expect(404);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe('Problema não encontrado.');
    });

    it('returns 409 Conflict when problem has linked sessions', async () => {
      const res = await postProblem(
        roomId,
        { titulo: 'Problema com Sessão Vinculada' },
        tutor1Token,
      ).expect(201);
      const created = res.body as ProblemResponseBody;

      const [table] = await dataSource.query<[{ id: string }]>(
        `INSERT INTO performance_tables (tutor_id, name, is_default)
         VALUES ($1, 'Barema', false)
         RETURNING id;`,
        [tutor1Id],
      );

      await dataSource.query(
        `INSERT INTO sessions (problem_id, performance_table_id, title, date, order_index)
         VALUES ($1, $2, 'Sessão 1', '2026-03-01', 1);`,
        [created.id, table.id],
      );

      const response = await deleteProblem(roomId, created.id, tutor1Token).expect(409);
      const body = response.body as ErrorResponseBody;
      expect(body.message).toBe(
        'O problema não pode ser excluído pois possui registros vinculados.',
      );
      expect(response.body).toMatchObject({
        detalhes: {
          sessoes: 1,
          notas: 0,
          feedbacks: 0,
          avaliacoes: 0,
          entregas: 0,
          anexosGerais: 0,
        },
      });

      await getProblemById(roomId, created.id, tutor1Token).expect(200);
    });

    it('preserves problem-level feedbacks and returns their count when deletion is blocked', async () => {
      const res = await postProblem(
        roomId,
        { titulo: 'Problema com Feedback Sem Sessão' },
        tutor1Token,
      ).expect(201);
      const created = res.body as ProblemResponseBody;

      await dataSource.query(
        `INSERT INTO feedback (autor_id, problema_id, destinatario_id, escopo, texto)
         VALUES ($1, $2, $3, 'PROBLEMA', 'Feedback geral');`,
        [tutor1Id, created.id, studentId],
      );

      const response = await deleteProblem(roomId, created.id, tutor1Token).expect(409);
      expect(response.body).toMatchObject({
        detalhes: {
          sessoes: 0,
          notas: 0,
          feedbacks: 1,
          avaliacoes: 0,
          entregas: 0,
          anexosGerais: 0,
        },
      });
      await getProblemById(roomId, created.id, tutor1Token).expect(200);

      const [countRow] = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*)::int AS count FROM feedback WHERE problema_id = $1;`,
        [created.id],
      );
      expect(Number(countRow.count)).toBe(1);
    });

    it('returns 204 No Content and reorders subsequent problems properly', async () => {
      const res1 = await postProblem(roomId, { titulo: 'Problema 1' }, tutor1Token).expect(201);
      const res2 = await postProblem(roomId, { titulo: 'Problema 2' }, tutor1Token).expect(201);
      const res3 = await postProblem(roomId, { titulo: 'Problema 3' }, tutor1Token).expect(201);

      const prob1 = res1.body as ProblemResponseBody;
      const prob2 = res2.body as ProblemResponseBody;
      const prob3 = res3.body as ProblemResponseBody;

      // Exclui o Problema 2
      await deleteProblem(roomId, prob2.id, tutor1Token).expect(204);

      // Problema 2 agora não é encontrado
      await getProblemById(roomId, prob2.id, tutor1Token).expect(404);

      // Problema 1 e Problema 3 permanecem na ordem sequencial correta
      const listRes = await getProblems(roomId, tutor1Token).expect(200);
      const list = listRes.body as ProblemResponseBody[];

      expect(list).toHaveLength(2);
      expect(list[0].id).toBe(prob1.id);
      expect(list[0].ordem).toBe(1);
      expect(list[1].id).toBe(prob3.id);
      expect(list[1].ordem).toBe(2);
    });
  });
});
