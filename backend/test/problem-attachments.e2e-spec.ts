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

const MISSING_ROOM_ID = '00000000-0000-4000-8000-000000000001';

jest.setTimeout(60000);

interface AttachmentFixture {
  tutor: TestUser;
  coTutor: TestUser;
  student: TestUser;
  otherStudent: TestUser;
  outsider: TestUser;
  roomId: string;
  problemId: string;
  secondProblemId: string;
  secondRoomProblemId: string;
}

const attachmentsPath = (room: string, problem: string) =>
  `/salas/${room}/problemas/${problem}/anexos`;

const createId = async (
  app: INestApplication,
  user: TestUser,
  path: string,
  body: object,
): Promise<string> => {
  const response = await api(app, user).post(path, body).expect(201);
  return (response.body as { id: string }).id;
};

const MEMBER_COLUMN = { room_tutors: 'tutor_id', room_students: 'student_id' } as const;

const linkRoomMember = async (
  dataSource: DataSource,
  table: keyof typeof MEMBER_COLUMN,
  roomId: string,
  userId: string,
): Promise<void> => {
  await dataSource.query(
    `INSERT INTO ${table} (room_id, ${MEMBER_COLUMN[table]}) VALUES ($1, $2);`,
    [roomId, userId],
  );
};

const seedAttachmentFixture = async (
  app: INestApplication,
  dataSource: DataSource,
): Promise<AttachmentFixture> => {
  const tutor = await insertUser(app, dataSource, 'responsavel@uefs.br');
  const coTutor = await insertUser(app, dataSource, 'cotutor@uefs.br');
  const student = await insertUser(app, dataSource, '20240101@discente.uefs.br', UserType.STUDENT);
  const otherStudent = await insertUser(
    app,
    dataSource,
    '20240102@discente.uefs.br',
    UserType.STUDENT,
  );
  const outsider = await insertUser(app, dataSource, '20240103@discente.uefs.br', UserType.STUDENT);
  const roomId = await createId(app, tutor, '/salas', {
    nome: 'MI Programação - TP01',
    codigoDisciplina: 'EXA863',
    semestre: '2026.2',
  });
  const secondRoomId = await createId(app, tutor, '/salas', {
    nome: 'MI Programação - TP02',
    codigoDisciplina: 'EXA864',
    semestre: '2026.2',
  });
  await insertDefaultPerformanceTable(dataSource, tutor.id);
  await linkRoomMember(dataSource, 'room_tutors', roomId, coTutor.id);
  await linkRoomMember(dataSource, 'room_students', roomId, student.id);
  await linkRoomMember(dataSource, 'room_students', roomId, otherStudent.id);
  const problems = {
    problemId: await createId(app, tutor, `/salas/${roomId}/problemas`, {
      titulo: 'Problema principal',
    }),
    secondProblemId: await createId(app, tutor, `/salas/${roomId}/problemas`, {
      titulo: 'Outro problema',
    }),
    secondRoomProblemId: await createId(app, tutor, `/salas/${secondRoomId}/problemas`, {
      titulo: 'Problema em outra sala',
    }),
  };
  return { tutor, coTutor, student, otherStudent, outsider, roomId, ...problems };
};

describe('Problem attachments (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let fx: AttachmentFixture;

  const mainPath = () => attachmentsPath(fx.roomId, fx.problemId);

  const upload = (user: TestUser, content: Buffer, fileName = 'Material de apoio.pdf') =>
    request(app.getHttpServer() as Server)
      .post(`/api${mainPath()}`)
      .set('Authorization', `Bearer ${user.token}`)
      .attach('arquivo', content, { filename: fileName, contentType: 'application/pdf' });

  const uploadBody = async (
    user: TestUser,
    content: Buffer,
    fileName?: string,
  ): Promise<AttachmentBody> =>
    (await upload(user, content, fileName).expect(201)).body as AttachmentBody;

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
    fx = await seedAttachmentFixture(app, dataSource);
  });

  describe('upload and download', () => {
    it('returns the metadata of a PDF uploaded by the tutor', async () => {
      const tutorFile = await uploadBody(fx.tutor, pdf(), 'Roteiro.pdf');

      expect(tutorFile).toMatchObject({
        nomeArquivo: 'Roteiro.pdf',
        tipo: 'application/pdf',
        tamanho: pdf().length,
        enviadoPor: { id: fx.tutor.id },
      });
    });

    it('records the enrolled student as the uploader of their PDF', async () => {
      const studentFile = await uploadBody(fx.student, pdf(64), 'Material de apoio.pdf');

      expect(studentFile.enviadoPor.id).toBe(fx.student.id);
    });

    it('lists the room attachments newest first for a co-tutor', async () => {
      const tutorFile = await uploadBody(fx.tutor, pdf(), 'Roteiro.pdf');
      const studentFile = await uploadBody(fx.student, pdf(64), 'Material de apoio.pdf');

      const list = (await api(app, fx.coTutor).get(mainPath()).expect(200))
        .body as AttachmentBody[];

      expect(list.map((item) => item.id)).toEqual([studentFile.id, tutorFile.id]);
    });

    it('lets an enrolled student download the stored PDF bytes', async () => {
      const tutorFile = await uploadBody(fx.tutor, pdf(), 'Roteiro.pdf');

      const download = await api(app, fx.student)
        .get(`${mainPath()}/${tutorFile.id}/arquivo`)
        .expect(200);

      expect(download.headers['content-type']).toContain('application/pdf');
      expect(download.body).toEqual(pdf());
    });

    it('rejects a file that is not a PDF', async () => {
      await upload(fx.tutor, Buffer.from('not a PDF')).expect(400);
    });

    it('rejects a PDF larger than 10 MB with a size message', async () => {
      await upload(fx.tutor, Buffer.concat([pdf(), Buffer.alloc(MAX_BYTES)]))
        .expect(413)
        .expect(({ body }: { body: ErrorBody }) => expect(body.message).toContain('10 MB'));
    });
  });

  describe('room membership checks', () => {
    let attachmentId: string;

    beforeEach(async () => {
      attachmentId = (await uploadBody(fx.tutor, pdf())).id;
    });

    it('forbids a student outside the room from every attachment route', async () => {
      await api(app, fx.outsider).get(mainPath()).expect(403);
      await upload(fx.outsider, pdf()).expect(403);
      await api(app, fx.outsider).get(`${mainPath()}/${attachmentId}/arquivo`).expect(403);
      await api(app, fx.outsider).delete(`${mainPath()}/${attachmentId}`).expect(403);
    });

    it('returns an empty list for another problem of the same room', async () => {
      await api(app, fx.otherStudent)
        .get(attachmentsPath(fx.roomId, fx.secondProblemId))
        .expect(200, []);
    });

    it('hides the attachment under another problem of the same room', async () => {
      await api(app, fx.student)
        .get(`${attachmentsPath(fx.roomId, fx.secondProblemId)}/${attachmentId}/arquivo`)
        .expect(404);
    });

    it('hides the attachment under a problem from another room', async () => {
      await api(app, fx.student)
        .get(`${attachmentsPath(fx.roomId, fx.secondRoomProblemId)}/${attachmentId}/arquivo`)
        .expect(404);
    });

    it('reports a missing room when listing attachments', async () => {
      await api(app, fx.otherStudent)
        .get(attachmentsPath(MISSING_ROOM_ID, fx.problemId))
        .expect(404);
    });

    it('grants read access to any enrolled student', async () => {
      await api(app, fx.otherStudent).get(`${mainPath()}/${attachmentId}/arquivo`).expect(200);
      await api(app, fx.otherStudent).get(mainPath()).expect(200);
    });

    it('forbids a student from deleting an attachment uploaded by someone else', async () => {
      await api(app, fx.otherStudent).delete(`${mainPath()}/${attachmentId}`).expect(403);
    });

    it('treats every attachment route of a deleted room as missing', async () => {
      await dataSource.query('UPDATE rooms SET deleted_at = now() WHERE id = $1;', [fx.roomId]);

      await api(app, fx.student).get(mainPath()).expect(404);
      await upload(fx.tutor, pdf()).expect(404);
    });
  });

  describe('removal', () => {
    it('lets a student remove their own attachment', async () => {
      const fromStudent = await uploadBody(fx.student, pdf());

      await api(app, fx.student).delete(`${mainPath()}/${fromStudent.id}`).expect(204);
      await api(app, fx.student).get(`${mainPath()}/${fromStudent.id}/arquivo`).expect(404);
    });

    it('lets a co-tutor remove an attachment uploaded by the tutor', async () => {
      const fromTutor = await uploadBody(fx.tutor, pdf(48));

      await api(app, fx.coTutor).delete(`${mainPath()}/${fromTutor.id}`).expect(204);
      await api(app, fx.coTutor).get(`${mainPath()}/${fromTutor.id}/arquivo`).expect(404);
    });
  });

  describe('problem deletion impact', () => {
    beforeEach(async () => {
      await upload(fx.tutor, pdf()).expect(201);
      await api(app, fx.student)
        .post(`/salas/${fx.roomId}/problemas/${fx.problemId}/entregas`, {
          url: 'https://example.com/entrega',
        })
        .expect(201);
    });

    it('counts general attachments separately from deliveries', async () => {
      const impact = (
        await api(app, fx.tutor)
          .get(`/salas/${fx.roomId}/problemas/${fx.problemId}/impacto-exclusao`)
          .expect(200)
      ).body as { entregas: number; anexosGerais: number };

      expect(impact).toMatchObject({ entregas: 1, anexosGerais: 1 });
    });

    it('blocks deleting a problem that still has attachments', async () => {
      const deletion = await api(app, fx.tutor)
        .delete(`/salas/${fx.roomId}/problemas/${fx.problemId}`)
        .expect(409);

      expect((deletion.body as ErrorBody).detalhes).toMatchObject({
        entregas: 1,
        anexosGerais: 1,
      });
    });
  });
});
