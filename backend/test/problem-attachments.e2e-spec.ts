import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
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

interface AttachmentBody {
  id: string;
  nomeArquivo: string;
  tipo: string;
  tamanho: number;
  enviadoPor: { id: string; nome: string };
  enviadoEm: string;
}

interface ErrorBody {
  message: string | string[];
  detalhes?: { entregas: number; anexosGerais: number };
}

const pdf = (extra = 32) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(extra, 1)]);
const MAX_BYTES = 10 * 1024 * 1024;

jest.setTimeout(60000);

describe('Problem attachments (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tutor: TestUser;
  let coTutor: TestUser;
  let student: TestUser;
  let otherStudent: TestUser;
  let outsider: TestUser;
  let roomId: string;
  let secondRoomId: string;
  let problemId: string;
  let secondProblemId: string;
  let secondRoomProblemId: string;

  const attachmentsPath = (room = roomId, problem = problemId) =>
    `/salas/${room}/problemas/${problem}/anexos`;

  const upload = (
    user: TestUser,
    content: Buffer,
    fileName = 'Material de apoio.pdf',
    field = 'arquivo',
    room = roomId,
    problem = problemId,
  ) =>
    request(app.getHttpServer() as Server)
      .post(`/api${attachmentsPath(room, problem)}`)
      .set('Authorization', `Bearer ${user.token}`)
      .attach(field, content, { filename: fileName, contentType: 'application/pdf' });

  beforeAll(async () => {
    const testApp = await createTestApp();
    app = testApp.app;
    dataSource = testApp.moduleRef.get(DataSource);
  });

  afterAll(async () => {
    await cleanDatabase(dataSource);
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(dataSource);
    tutor = await insertUser(app, dataSource, 'responsavel@uefs.br');
    coTutor = await insertUser(app, dataSource, 'cotutor@uefs.br');
    student = await insertUser(app, dataSource, '20240101@discente.uefs.br', UserType.STUDENT);
    otherStudent = await insertUser(app, dataSource, '20240102@discente.uefs.br', UserType.STUDENT);
    outsider = await insertUser(app, dataSource, '20240103@discente.uefs.br', UserType.STUDENT);
    const createdRoom = await api(app, tutor)
      .post('/salas', {
        nome: 'MI Programação - TP01',
        codigoDisciplina: 'EXA863',
        semestre: '2026.2',
      })
      .expect(201);
    roomId = (createdRoom.body as { id: string }).id;
    const createdSecondRoom = await api(app, tutor)
      .post('/salas', {
        nome: 'MI Programação - TP02',
        codigoDisciplina: 'EXA864',
        semestre: '2026.2',
      })
      .expect(201);
    secondRoomId = (createdSecondRoom.body as { id: string }).id;
    await insertDefaultPerformanceTable(dataSource, tutor.id);
    await dataSource.query('INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);', [
      roomId,
      coTutor.id,
    ]);
    await dataSource.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2);', [
      roomId,
      student.id,
    ]);
    await dataSource.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2);', [
      roomId,
      otherStudent.id,
    ]);
    const first = await api(app, tutor)
      .post(`/salas/${roomId}/problemas`, { titulo: 'Problema principal' })
      .expect(201);
    problemId = (first.body as { id: string }).id;
    const second = await api(app, tutor)
      .post(`/salas/${roomId}/problemas`, { titulo: 'Outro problema' })
      .expect(201);
    secondProblemId = (second.body as { id: string }).id;
    const secondRoomProblem = await api(app, tutor)
      .post(`/salas/${secondRoomId}/problemas`, { titulo: 'Problema em outra sala' })
      .expect(201);
    secondRoomProblemId = (secondRoomProblem.body as { id: string }).id;
  });

  it('stores, lists, and downloads PDFs for members of the problem room', async () => {
    const tutorFile = (await upload(tutor, pdf(), 'Roteiro.pdf').expect(201))
      .body as AttachmentBody;
    const studentFile = (await upload(student, pdf(64), 'Material de apoio.pdf').expect(201))
      .body as AttachmentBody;

    expect(tutorFile).toMatchObject({
      nomeArquivo: 'Roteiro.pdf',
      tipo: 'application/pdf',
      tamanho: pdf().length,
      enviadoPor: { id: tutor.id },
    });
    expect(studentFile.enviadoPor.id).toBe(student.id);

    const list = (await api(app, coTutor).get(attachmentsPath()).expect(200))
      .body as AttachmentBody[];
    expect(list.map((item) => item.id)).toEqual([studentFile.id, tutorFile.id]);
    const download = await api(app, student)
      .get(`${attachmentsPath()}/${tutorFile.id}/arquivo`)
      .expect(200);
    expect(download.headers['content-type']).toContain('application/pdf');
    expect(download.body).toEqual(pdf());
  });

  it('rejects invalid and oversized files', async () => {
    await upload(tutor, Buffer.from('not a PDF')).expect(400);
    await upload(tutor, Buffer.concat([pdf(), Buffer.alloc(MAX_BYTES)]))
      .expect(413)
      .expect(({ body }: { body: ErrorBody }) => expect(body.message).toContain('10 MB'));
  });

  it('checks room membership and the complete room-problem-attachment chain', async () => {
    const attachment = (await upload(tutor, pdf()).expect(201)).body as AttachmentBody;

    await api(app, outsider).get(attachmentsPath()).expect(403);
    await upload(outsider, pdf()).expect(403);
    await api(app, outsider).get(`${attachmentsPath()}/${attachment.id}/arquivo`).expect(403);
    await api(app, outsider).delete(`${attachmentsPath()}/${attachment.id}`).expect(403);
    await api(app, otherStudent).get(attachmentsPath(roomId, secondProblemId)).expect(200, []);
    await api(app, student)
      .get(`${attachmentsPath(roomId, secondProblemId)}/${attachment.id}/arquivo`)
      .expect(404);
    await api(app, student)
      .get(`${attachmentsPath(roomId, secondRoomProblemId)}/${attachment.id}/arquivo`)
      .expect(404);
    await api(app, otherStudent)
      .get(attachmentsPath('00000000-0000-4000-8000-000000000001', problemId))
      .expect(404);
    await api(app, otherStudent).get(`${attachmentsPath()}/${attachment.id}/arquivo`).expect(200);
    await api(app, otherStudent).get(attachmentsPath()).expect(200);
    await api(app, otherStudent).delete(`${attachmentsPath()}/${attachment.id}`).expect(403);

    await dataSource.query('UPDATE rooms SET deleted_at = now() WHERE id = $1;', [roomId]);
    await api(app, student).get(attachmentsPath()).expect(404);
    await upload(tutor, pdf()).expect(404);
  });

  it('lets a student remove their own attachment and co-tutors manage any attachment', async () => {
    const fromStudent = (await upload(student, pdf()).expect(201)).body as AttachmentBody;
    const fromTutor = (await upload(tutor, pdf(48)).expect(201)).body as AttachmentBody;

    await api(app, student).delete(`${attachmentsPath()}/${fromStudent.id}`).expect(204);
    await api(app, coTutor).delete(`${attachmentsPath()}/${fromTutor.id}`).expect(204);
    await api(app, student).get(`${attachmentsPath()}/${fromStudent.id}/arquivo`).expect(404);
  });

  it('counts general attachments separately from deliveries and protects the problem from deletion', async () => {
    await upload(tutor, pdf()).expect(201);
    await api(app, student)
      .post(`/salas/${roomId}/problemas/${problemId}/entregas`, {
        url: 'https://example.com/entrega',
      })
      .expect(201);

    const impact = (
      await api(app, tutor)
        .get(`/salas/${roomId}/problemas/${problemId}/impacto-exclusao`)
        .expect(200)
    ).body as { entregas: number; anexosGerais: number };
    expect(impact).toMatchObject({ entregas: 1, anexosGerais: 1 });

    const deletion = await api(app, tutor)
      .delete(`/salas/${roomId}/problemas/${problemId}`)
      .expect(409);
    expect((deletion.body as ErrorBody).detalhes).toMatchObject({
      entregas: 1,
      anexosGerais: 1,
    });
  });
});
