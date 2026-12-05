import type { Server } from 'node:http';
import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { UserType } from '@/users/domain/enums/user-type.enum';
import { createTestApp } from './helpers/create-test-app';
import {
  acceptCurrentTermForAllUsers,
  cleanDatabase,
  insertDefaultPerformanceTable,
  signAccessToken,
} from './helpers/fixtures';

interface ProblemFormulaResponseBody {
  escopo: string;
  padrao: boolean;
  versao: number | null;
  componentes: Array<{
    tipo: string;
    referenciaId: string | null;
    nome: string | null;
    peso: number;
  }>;
}

interface SessionFormulaResponseBody {
  padrao: boolean;
  versao: number | null;
  componentes: Array<{
    tipo: string;
    peso: number;
  }>;
}

interface ErrorResponseBody {
  message: string;
}

interface FormulaScenario {
  ownerToken: string;
  coTutorToken: string;
  unrelatedTutorToken: string;
  roomId: string;
  problemId: string;
  sessionId: string;
}

const insertTutor = async (dataSource: DataSource, name: string, email: string) => {
  const [row] = await dataSource.query<[{ id: string }]>(
    `INSERT INTO users (name, email, password_hash, type, active)
     VALUES ($1, $2, 'hash', '${UserType.TUTOR}', true)
     RETURNING id;`,
    [name, email],
  );
  return row.id;
};

const insertRoomProblemSession = async (
  dataSource: DataSource,
  ownerTutorId: string,
  coTutorId: string,
) => {
  await insertDefaultPerformanceTable(dataSource, ownerTutorId);
  const [room] = await dataSource.query<[{ id: string }]>(
    `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
     VALUES ($1, 'Engenharia de Software', 'EXA123', 'ROOMFORM1', '2026.2', true)
     RETURNING id;`,
    [ownerTutorId],
  );
  await dataSource.query(`INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);`, [
    room.id,
    coTutorId,
  ]);
  const [problem] = await dataSource.query<[{ id: string }]>(
    `INSERT INTO problems (room_id, title, description, order_index, created_by)
     VALUES ($1, 'Problema 1', 'Descrição do problema', 1, $2)
     RETURNING id;`,
    [room.id, ownerTutorId],
  );
  const [session] = await dataSource.query<[{ id: string }]>(
    `INSERT INTO sessions (problem_id, title, date, order_index)
     VALUES ($1, 'Sessão 1', '2026-10-15', 1)
     RETURNING id;`,
    [problem.id],
  );
  return { roomId: room.id, problemId: problem.id, sessionId: session.id };
};

const seedFormulaScenario = async (
  app: INestApplication,
  dataSource: DataSource,
): Promise<FormulaScenario> => {
  const ownerTutorId = await insertTutor(dataSource, 'Carlos Professor', 'carlos.formula@uefs.br');
  const coTutorId = await insertTutor(dataSource, 'Maria Co-tutora', 'maria.formula@uefs.br');
  const unrelatedTutorId = await insertTutor(
    dataSource,
    'Joaquim Outro',
    'joaquim.formula@uefs.br',
  );
  await acceptCurrentTermForAllUsers(dataSource);
  const ids = await insertRoomProblemSession(dataSource, ownerTutorId, coTutorId);
  return {
    ownerToken: signAccessToken(app, ownerTutorId, 'carlos.formula@uefs.br', UserType.TUTOR),
    coTutorToken: signAccessToken(app, coTutorId, 'maria.formula@uefs.br', UserType.TUTOR),
    unrelatedTutorToken: signAccessToken(
      app,
      unrelatedTutorId,
      'joaquim.formula@uefs.br',
      UserType.TUTOR,
    ),
    ...ids,
  };
};

describe('Formula Retrieval Authorization (e2e)', () => {
  let app: INestApplication;
  let s: FormulaScenario;

  const server = () => request(app.getHttpServer() as Server);

  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await cleanDatabase(app.get(DataSource));
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(app.get(DataSource));
    s = await seedFormulaScenario(app, app.get(DataSource));
  });

  describe('GET /salas/:salaId/problemas/:problemaId/formula', () => {
    it('Success (200 OK): A co-tutor who did not create the formula receives the default problem formula', async () => {
      const response = await server()
        .get(`/api/salas/${s.roomId}/problemas/${s.problemId}/formula`)
        .set('Authorization', `Bearer ${s.coTutorToken}`)
        .expect(200);

      const body = response.body as ProblemFormulaResponseBody;
      expect(body).toMatchObject({
        escopo: 'PROBLEMA',
        padrao: true,
        versao: null,
      });
      expect(body.componentes).toEqual([
        {
          tipo: 'MEDIA_SESSOES',
          referenciaId: null,
          nome: 'Média das Sessões',
          peso: 100,
        },
      ]);
    });

    it('Success (200 OK): A co-tutor receives customized problem formula created by the owner', async () => {
      await server()
        .put(`/api/salas/${s.roomId}/problemas/${s.problemId}/formula`)
        .set('Authorization', `Bearer ${s.ownerToken}`)
        .send({
          escopo: 'PROBLEMA',
          componentes: [{ tipo: 'MEDIA_SESSOES', peso: 100 }],
        })
        .expect(200);

      const response = await server()
        .get(`/api/salas/${s.roomId}/problemas/${s.problemId}/formula`)
        .set('Authorization', `Bearer ${s.coTutorToken}`)
        .expect(200);

      const body = response.body as ProblemFormulaResponseBody;
      expect(body).toMatchObject({
        escopo: 'PROBLEMA',
        padrao: false,
        versao: 1,
      });
      expect(body.componentes).toEqual([
        {
          tipo: 'MEDIA_SESSOES',
          referenciaId: null,
          nome: 'Média das Sessões',
          peso: 100,
        },
      ]);
    });

    it('Failure (403 Forbidden): A tutor with no relation to the class is blocked from the problem formula', async () => {
      const response = await server()
        .get(`/api/salas/${s.roomId}/problemas/${s.problemId}/formula`)
        .set('Authorization', `Bearer ${s.unrelatedTutorToken}`)
        .expect(403);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toMatch(/Você não tem permissão para acessar ou modificar esta sala/i);
    });
  });

  describe('GET /sessoes/:sessaoId/formula', () => {
    it('Success (200 OK): A co-tutor who did not create the formula receives the default session formula', async () => {
      const response = await server()
        .get(`/api/sessoes/${s.sessionId}/formula`)
        .set('Authorization', `Bearer ${s.coTutorToken}`)
        .expect(200);

      const body = response.body as SessionFormulaResponseBody;
      expect(body).toMatchObject({
        padrao: true,
        versao: null,
      });
      expect(body.componentes).toEqual([
        { tipo: 'CRITERIOS', peso: 70 },
        { tipo: 'PAPEL', peso: 30 },
      ]);
    });

    it('Success (200 OK): A co-tutor receives customized session formula created by the owner', async () => {
      await server()
        .put(`/api/sessoes/${s.sessionId}/formula`)
        .set('Authorization', `Bearer ${s.ownerToken}`)
        .send({
          componentes: [
            { tipo: 'CRITERIOS', peso: 60 },
            { tipo: 'PAPEL', peso: 40 },
          ],
        })
        .expect(200);

      const response = await server()
        .get(`/api/sessoes/${s.sessionId}/formula`)
        .set('Authorization', `Bearer ${s.coTutorToken}`)
        .expect(200);

      const body = response.body as SessionFormulaResponseBody;
      expect(body).toMatchObject({
        padrao: false,
        versao: 2,
      });
      expect(body.componentes).toEqual([
        { tipo: 'CRITERIOS', peso: 60 },
        { tipo: 'PAPEL', peso: 40 },
      ]);
    });

    it('Failure (403 Forbidden): A tutor with no relation to the class is blocked from the session formula', async () => {
      const response = await server()
        .get(`/api/sessoes/${s.sessionId}/formula`)
        .set('Authorization', `Bearer ${s.unrelatedTutorToken}`)
        .expect(403);

      const body = response.body as ErrorResponseBody;
      expect(body.message).toMatch(/Você não tem permissão para acessar ou modificar esta sala/i);
    });
  });
});
