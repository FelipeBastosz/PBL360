import type { Server } from 'node:http';
import { type INestApplication } from '@nestjs/common';
import { type TestingModule } from '@nestjs/testing';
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

interface StudentFeedbackResponse {
  id: string;
  escopo: string;
  destinatarioId: string;
  nota: number | null;
  texto: string;
}

interface GeneralFeedbackResponse {
  id: string;
  escopo: string;
  texto: string;
}

interface ProblemFeedbacksResponse {
  geral: GeneralFeedbackResponse | null;
  alunos: StudentFeedbackResponse[];
}

interface FeedbackRevisionResponse {
  nota: number | null;
  texto: string;
  editadoPor: string;
  editadoEm: string;
}

describe('Feedbacks (e2e)', () => {
  let moduleRef: TestingModule;
  let app: INestApplication;
  let dataSource: DataSource;

  let ownerTutorId: string;
  let coTutorId: string;
  let otherTutorId: string;
  let student1Id: string;

  let ownerToken: string;
  let coTutorToken: string;
  let otherTutorToken: string;
  let student1Token: string;

  let roomId: string;
  let problemId: string;
  let sessionId: string;

  const server = () => request(app.getHttpServer() as Server);

  beforeAll(async () => {
    ({ app, moduleRef } = await createTestApp());
    dataSource = moduleRef.get(DataSource);
  }, 30000);

  afterAll(async () => {
    if (dataSource) await cleanDatabase(dataSource);
    if (app) await app.close();
  }, 30000);

  beforeEach(async () => {
    await cleanDatabase(dataSource);

    const [owner] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (name, email, password_hash, type, active)
       VALUES ('Carlos Professor', 'carlos@uefs.br', 'hash', '${UserType.TUTOR}', true)
       RETURNING id;`,
    );
    ownerTutorId = owner.id;

    const [coTutor] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (name, email, password_hash, type, active)
       VALUES ('Maria Co-tutora', 'maria@uefs.br', 'hash', '${UserType.TUTOR}', true)
       RETURNING id;`,
    );
    coTutorId = coTutor.id;

    const [otherTutor] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (name, email, password_hash, type, active)
       VALUES ('Outro Tutor', 'outro@uefs.br', 'hash', '${UserType.TUTOR}', true)
       RETURNING id;`,
    );
    otherTutorId = otherTutor.id;

    const [student] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO users (name, email, password_hash, type, registration_number, active)
       VALUES ('Lucas Aluno', 'lucas@discente.uefs.br', 'hash', '${UserType.STUDENT}', '20260001', true)
       RETURNING id;`,
    );
    student1Id = student.id;

    const [room] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
       VALUES ($1, 'Engenharia de Software', 'EXA123', 'ROOM1234', '2026.2', true)
       RETURNING id;`,
      [ownerTutorId],
    );
    roomId = room.id;

    await insertDefaultPerformanceTable(dataSource, ownerTutorId);

    await dataSource.query(`INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);`, [
      roomId,
      coTutorId,
    ]);

    await dataSource.query(`INSERT INTO room_students (room_id, student_id) VALUES ($1, $2);`, [
      roomId,
      student1Id,
    ]);

    const [problem] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO problems (room_id, title, description, order_index, created_by)
       VALUES ($1, 'Problema 1', 'Descrição do problema', 1, $2)
       RETURNING id;`,
      [roomId, ownerTutorId],
    );
    problemId = problem.id;

    const [session] = await dataSource.query<[{ id: string }]>(
      `INSERT INTO sessions (problem_id, title, description, date, order_index, status)
       VALUES ($1, 'Sessão 1', 'Abertura', '2026-10-15', 1, 'agendada')
       RETURNING id;`,
      [problemId],
    );
    sessionId = session.id;

    await acceptCurrentTermForAllUsers(dataSource);

    ownerToken = signAccessToken(app, ownerTutorId, 'carlos@uefs.br', UserType.TUTOR);
    coTutorToken = signAccessToken(app, coTutorId, 'maria@uefs.br', UserType.TUTOR);
    otherTutorToken = signAccessToken(app, otherTutorId, 'outro@uefs.br', UserType.TUTOR);
    student1Token = signAccessToken(app, student1Id, 'lucas@discente.uefs.br', UserType.STUDENT);
  });

  describe('Authorization Matrix for Problem Feedbacks', () => {
    it('allows owner tutor to save student and general problem feedback and view them', async () => {
      const studentRes = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ nota: 9.0, texto: 'Ótima participação e fundamentação.' })
        .expect(200);

      const studentBody = studentRes.body as StudentFeedbackResponse;
      expect(studentBody).toMatchObject({
        escopo: 'ALUNO',
        destinatarioId: student1Id,
        nota: 9,
        texto: 'Ótima participação e fundamentação.',
      });

      const generalRes = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'Excelente discussão da turma sobre a arquitetura.' })
        .expect(200);

      const generalBody = generalRes.body as GeneralFeedbackResponse;
      expect(generalBody).toMatchObject({
        escopo: 'PROBLEMA',
        texto: 'Excelente discussão da turma sobre a arquitetura.',
      });

      const listRes = await server()
        .get(`/api/salas/${roomId}/problemas/${problemId}/feedbacks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      const listBody = listRes.body as ProblemFeedbacksResponse;
      expect(listBody.geral).toMatchObject({ escopo: 'PROBLEMA' });
      expect(listBody.alunos).toHaveLength(1);
    });

    it('clears general problem feedback with empty or whitespace text, is idempotent, and rejects over 2000 chars', async () => {
      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'Feedback inicial da turma.' })
        .expect(200);

      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'Feedback editado da turma.' })
        .expect(200);

      const cleared = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: '' })
        .expect(200);
      expect(cleared.text).toBe('null');

      const listRes = await server()
        .get(`/api/salas/${roomId}/problemas/${problemId}/feedbacks`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      expect((listRes.body as ProblemFeedbacksResponse).geral).toBeNull();

      const studentView = await server()
        .get(`/api/salas/${roomId}/problemas/${problemId}/meus-feedbacks`)
        .set('Authorization', `Bearer ${student1Token}`)
        .expect(200);
      expect((studentView.body as { geral: unknown }).geral).toBeNull();

      // Idempotent when clearing again with spaces
      const idempotent = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: '   ' })
        .expect(200);
      expect(idempotent.text).toBe('null');

      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'a'.repeat(2001) })
        .expect(400);
    });

    it('allows co-tutor to update student feedback and creates a revision history', async () => {
      const initial = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          nota: 8.0,
          texto: 'Feedback inicial do tutor responsável.',
          justificativa: 'Ajuste de nota após reavaliação pelo tutor responsável.',
        })
        .expect(200);

      const initialBody = initial.body as StudentFeedbackResponse;

      const updated = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${coTutorToken}`)
        .send({
          nota: 9.5,
          texto: 'Revisão e melhoria do feedback pela co-tutora.',
          justificativa: 'Revisão e melhoria da nota pela co-tutora responsável.',
        })
        .expect(200);

      const updatedBody = updated.body as StudentFeedbackResponse;
      expect(updatedBody.nota).toBe(9.5);

      const revisionsRes = await server()
        .get(`/api/feedbacks/${initialBody.id}/revisoes`)
        .set('Authorization', `Bearer ${coTutorToken}`)
        .expect(200);

      const revisions = revisionsRes.body as FeedbackRevisionResponse[];
      expect(revisions.length).toBeGreaterThanOrEqual(1);
      expect(revisions[0]).toMatchObject({
        texto: 'Feedback inicial do tutor responsável.',
        nota: 8,
        editadoPor: 'Maria Co-tutora',
      });
    });

    it('rejects problem feedback modification by a tutor of another room (403)', async () => {
      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${otherTutorToken}`)
        .send({
          nota: 7.0,
          texto: 'Tentativa de outro tutor.',
          justificativa: 'Tentativa de alteração de nota sem autorização.',
        })
        .expect(403);

      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
        .set('Authorization', `Bearer ${otherTutorToken}`)
        .send({ texto: 'Tentativa de outro tutor.' })
        .expect(403);

      await server()
        .get(`/api/salas/${roomId}/problemas/${problemId}/feedbacks`)
        .set('Authorization', `Bearer ${otherTutorToken}`)
        .expect(403);
    });

    it('rejects problem feedback modification and listing by a student (403)', async () => {
      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({
          nota: 10,
          texto: 'Aluno tentando avaliar.',
          justificativa: 'Tentativa de alteração de nota por aluno.',
        })
        .expect(403);

      await server()
        .get(`/api/salas/${roomId}/problemas/${problemId}/feedbacks`)
        .set('Authorization', `Bearer ${student1Token}`)
        .expect(403);
    });

    it('rejects unauthenticated requests with 401', async () => {
      await server().get(`/api/salas/${roomId}/problemas/${problemId}/feedbacks`).expect(401);
    });
  });

  describe('Authorization Matrix for Session Feedbacks', () => {
    it('allows owner and co-tutor to save and retrieve session feedback', async () => {
      await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'Participação ativa na primeira sessão.' })
        .expect(200);

      const getRes = await server()
        .get(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${coTutorToken}`)
        .expect(200);

      expect(getRes.body).toMatchObject({
        texto: 'Participação ativa na primeira sessão.',
      });
    });

    it('clears student session feedback with empty or whitespace text without altering grades and is idempotent', async () => {
      await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'Primeiro feedback da sessão.' })
        .expect(200);

      await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'Feedback atualizado da sessão.' })
        .expect(200);

      const cleared = await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: '' })
        .expect(200);
      expect(cleared.text).toBe('null');

      const afterGet = await server()
        .get(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      expect(afterGet.text).toBe('null');

      // Idempotent clear with whitespace
      const idempotent = await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: '   ' })
        .expect(200);
      expect(idempotent.text).toBe('null');

      await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: 'a'.repeat(2001) })
        .expect(400);
    });

    it('rejects session feedback by other tutor and student (403)', async () => {
      await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${otherTutorToken}`)
        .send({ texto: 'Tentativa indevida.' })
        .expect(403);

      await server()
        .get(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${otherTutorToken}`)
        .expect(403);

      await server()
        .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${student1Token}`)
        .send({ texto: 'Aluno tentando editar feedback.' })
        .expect(403);

      await server()
        .get(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
        .set('Authorization', `Bearer ${student1Token}`)
        .expect(403);
    });
  });

  describe('Optional student problem feedback and concurrent saves', () => {
    it('clears student problem feedback idempotently, preserves session grade overrides, and rejects over 2000 chars', async () => {
      // Idempotent when clearing a feedback that does not exist yet
      const initialEmpty = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ texto: '' })
        .expect(200);
      expect(initialEmpty.text).toBe('null');

      // Save problem-level student feedback without session, then clear it with whitespace
      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ nota: null, texto: 'Comentário individual inicial.' })
        .expect(200);

      const cleared = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ nota: null, texto: '   ' })
        .expect(200);
      expect(cleared.text).toBe('null');

      // Save session-linked student feedback with grade, then clear only comment preserving grade
      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ sessao_id: sessionId, nota: 9.5, texto: 'Comentário da sessão.' })
        .expect(200);

      const clearedWithGrade = await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ sessao_id: sessionId, nota: 9.5, texto: '' })
        .expect(200);
      expect(clearedWithGrade.body).toMatchObject({
        escopo: 'ALUNO',
        sessaoId: sessionId,
        nota: 9.5,
        texto: '',
      });

      const gradesRes = await server()
        .get(`/api/salas/${roomId}/problemas/${problemId}/notas`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const studentGrades = (
        gradesRes.body as {
          alunos: Array<{ alunoId: string; sessoes: Array<{ sessaoId: string; nota: number }> }>;
        }
      ).alunos.find((a) => a.alunoId === student1Id);
      expect(studentGrades?.sessoes.find((s) => s.sessaoId === sessionId)?.nota).toBe(9.5);

      await server()
        .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ nota: 9.5, texto: 'a'.repeat(2001) })
        .expect(400);
    });

    it('prevents duplicate rows under concurrent saves across general, session, and student scopes', async () => {
      const generalResponses = await Promise.all([
        server()
          .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ texto: 'Feedback geral concorrente A.' }),
        server()
          .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/geral`)
          .set('Authorization', `Bearer ${coTutorToken}`)
          .send({ texto: 'Feedback geral concorrente B.' }),
      ]);
      expect(generalResponses.map((r) => r.status)).toEqual([200, 200]);

      const [generalCount] = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*)::text AS count FROM feedback WHERE problema_id = $1 AND escopo = 'PROBLEMA';`,
        [problemId],
      );
      expect(Number(generalCount.count)).toBe(1);

      const sessionResponses = await Promise.all([
        server()
          .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ texto: 'Feedback sessão concorrente A.' }),
        server()
          .put(`/api/sessoes/${sessionId}/alunos/${student1Id}/feedback`)
          .set('Authorization', `Bearer ${coTutorToken}`)
          .send({ texto: 'Feedback sessão concorrente B.' }),
      ]);
      expect(sessionResponses.map((r) => r.status)).toEqual([200, 200]);

      const [sessionCount] = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*)::text AS count FROM feedback WHERE sessao_id = $1 AND destinatario_id = $2 AND escopo = 'SESSAO';`,
        [sessionId, student1Id],
      );
      expect(Number(sessionCount.count)).toBe(1);

      const studentNullSessionResponses = await Promise.all([
        server()
          .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ nota: 8.5, texto: 'Feedback aluno concorrente A.' }),
        server()
          .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
          .set('Authorization', `Bearer ${coTutorToken}`)
          .send({ nota: 8.5, texto: 'Feedback aluno concorrente B.' }),
      ]);
      expect(studentNullSessionResponses.map((r) => r.status)).toEqual([200, 200]);

      const [studentNullCount] = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*)::text AS count FROM feedback WHERE problema_id = $1 AND destinatario_id = $2 AND escopo = 'ALUNO' AND sessao_id IS NULL;`,
        [problemId, student1Id],
      );
      expect(Number(studentNullCount.count)).toBe(1);

      const studentSessionResponses = await Promise.all([
        server()
          .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({ sessao_id: sessionId, nota: 9.0, texto: 'Feedback aluno sessão A.' }),
        server()
          .put(`/api/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${student1Id}`)
          .set('Authorization', `Bearer ${coTutorToken}`)
          .send({ sessao_id: sessionId, nota: 9.0, texto: 'Feedback aluno sessão B.' }),
      ]);
      expect(studentSessionResponses.map((r) => r.status)).toEqual([200, 200]);

      const [studentSessionCount] = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*)::text AS count FROM feedback WHERE problema_id = $1 AND destinatario_id = $2 AND escopo = 'ALUNO' AND sessao_id = $3;`,
        [problemId, student1Id, sessionId],
      );
      expect(Number(studentSessionCount.count)).toBe(1);
    });
  });
});
