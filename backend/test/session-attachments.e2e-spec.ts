import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AddAttachmentCategory1793600000000 } from '@/migrations/1793600000000-AddAttachmentCategory';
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
  categoria: string;
  enviadoPor: { id: string; nome: string };
  enviadoEm: string;
}

interface ErrorBody {
  message: string | string[];
}

interface ScenarioUsers {
  tutor: TestUser;
  student: TestUser;
  colleague: TestUser;
  stranger: TestUser;
}

interface Scenario extends ScenarioUsers {
  roomId: string;
  sessionId: string;
  attachmentsPath: string;
}

const MAX_BYTES = 10 * 1024 * 1024;

const pdf = (extra = 32) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(extra, 1)]);

const seedUsers = async (app: INestApplication, dataSource: DataSource): Promise<ScenarioUsers> => {
  const tutor = await insertUser(app, dataSource, 'carlos@uefs.br');
  const student = await insertUser(app, dataSource, '20240101@discente.uefs.br', UserType.STUDENT);
  const colleague = await insertUser(
    app,
    dataSource,
    '20240103@discente.uefs.br',
    UserType.STUDENT,
  );
  const stranger = await insertUser(app, dataSource, '20240102@discente.uefs.br', UserType.STUDENT);
  await dataSource.query("UPDATE users SET name = 'Ana Souza' WHERE id = $1;", [student.id]);
  return { tutor, student, colleague, stranger };
};

const seedScenario = async (app: INestApplication, dataSource: DataSource): Promise<Scenario> => {
  const users = await seedUsers(app, dataSource);
  const room = await api(app, users.tutor)
    .post('/salas', {
      nome: 'MI Programação - TP01',
      codigoDisciplina: 'EXA863',
      semestre: '2026.2',
    })
    .expect(201);
  const roomId = (room.body as { id: string }).id;
  await insertDefaultPerformanceTable(dataSource, users.tutor.id);
  await dataSource.query(
    'INSERT INTO room_students (room_id, student_id) VALUES ($1, $2), ($1, $3);',
    [roomId, users.student.id, users.colleague.id],
  );
  const problem = await api(app, users.tutor)
    .post(`/salas/${roomId}/problemas`, { titulo: 'Sistema de biblioteca' })
    .expect(201);
  const problemId = (problem.body as { id: string }).id;
  const session = await api(app, users.tutor)
    .post(`/salas/${roomId}/problemas/${problemId}/sessoes`, {
      titulo: 'Abertura',
      descricao: null,
      data: '01-10-2026',
    })
    .expect(201);
  const sessionId = (session.body as { id: string }).id;
  return { ...users, roomId, sessionId, attachmentsPath: `/sessoes/${sessionId}/anexos` };
};

const pdfParser = (res: request.Response, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

jest.setTimeout(60000);

describe('Session attachments (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let s: Scenario;

  const multipart = (user: TestUser) =>
    request(app.getHttpServer() as Server)
      .post(`/api${s.attachmentsPath}`)
      .set('Authorization', `Bearer ${user.token}`);

  const upload = (
    user: TestUser,
    content: Buffer,
    fileName = 'Relatório Parcial.pdf',
    field = 'arquivo',
    categoria: string | null = 'ANEXO_SESSAO',
  ) => {
    const req = multipart(user).attach(field, content, {
      filename: fileName,
      contentType: 'application/pdf',
    });
    return categoria === null ? req : req.field('categoria', categoria);
  };

  const assignTableSecretary = (member: TestUser = s.student) =>
    api(app, s.tutor)
      .put(`/sessoes/${s.sessionId}/papeis/${member.id}`, {
        papel: 'SECRETARIO_MESA',
        transferir: true,
      })
      .expect(200);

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
    s = await seedScenario(app, dataSource);
  });

  describe('room members reading sessions', () => {
    it('lets an enrolled student list the room sessions with their problem', async () => {
      const response = await api(app, s.student).get(`/salas/${s.roomId}/sessoes`).expect(200);

      expect(response.body).toEqual([
        expect.objectContaining({
          id: s.sessionId,
          titulo: 'Abertura',
          data: '01-10-2026',
          problemaTitulo: 'Sistema de biblioteca',
        }),
      ]);
    });

    it('lets an enrolled student open a session', async () => {
      const response = await api(app, s.student).get(`/sessoes/${s.sessionId}`).expect(200);

      expect(response.body).toMatchObject({
        id: s.sessionId,
        salaId: s.roomId,
        problemaTitulo: 'Sistema de biblioteca',
      });
    });

    it('keeps a student who is not enrolled out', async () => {
      await api(app, s.stranger).get(`/salas/${s.roomId}/sessoes`).expect(403);
      await api(app, s.stranger).get(`/sessoes/${s.sessionId}`).expect(403);
    });
  });

  describe('uploading', () => {
    describe('storing and listing', () => {
      const uploadAttachmentThenTableReport = async () => {
        const fromStudent = (
          await upload(s.student, pdf(), 'Relatório Parcial.pdf', 'arquivo', 'ANEXO_SESSAO').expect(
            201,
          )
        ).body as AttachmentBody;
        await assignTableSecretary();
        const fromSecretary = (
          await upload(
            s.student,
            pdf(64),
            'Relatório Mesa.pdf',
            'arquivo',
            'RELATORIO_MESA',
          ).expect(201)
        ).body as AttachmentBody;
        return { fromStudent, fromSecretary };
      };

      it('returns the metadata of a stored session attachment', async () => {
        const { fromStudent } = await uploadAttachmentThenTableReport();

        expect(fromStudent).toMatchObject({
          nomeArquivo: 'Relatório Parcial.pdf',
          tipo: 'application/pdf',
          tamanho: pdf().length,
          categoria: 'ANEXO_SESSAO',
          enviadoPor: { id: s.student.id, nome: 'Ana Souza' },
        });
      });

      it('returns the metadata of a table report stored by the secretary', async () => {
        const { fromSecretary } = await uploadAttachmentThenTableReport();

        expect(fromSecretary).toMatchObject({
          nomeArquivo: 'Relatório Mesa.pdf',
          categoria: 'RELATORIO_MESA',
          enviadoPor: { id: s.student.id },
        });
      });

      it('lists the session attachments newest first', async () => {
        await uploadAttachmentThenTableReport();

        const list = (await api(app, s.student).get(s.attachmentsPath).expect(200))
          .body as AttachmentBody[];
        expect(list.map((item) => ({ nome: item.nomeArquivo, categoria: item.categoria }))).toEqual(
          [
            { nome: 'Relatório Mesa.pdf', categoria: 'RELATORIO_MESA' },
            { nome: 'Relatório Parcial.pdf', categoria: 'ANEXO_SESSAO' },
          ],
        );
      });

      it('shows the secretary table report to the other room members', async () => {
        const { fromSecretary } = await uploadAttachmentThenTableReport();

        const colleagueList = (await api(app, s.colleague).get(s.attachmentsPath).expect(200))
          .body as AttachmentBody[];
        expect(colleagueList.map((item) => item.id)).toContain(fromSecretary.id);
      });
    });

    describe('table report upload rules', () => {
      it('forbids the tutor from uploading a table report', async () => {
        await upload(s.tutor, pdf(), 'Relatorio.pdf', 'arquivo', 'RELATORIO_MESA').expect(403);
      });

      it('forbids a student without the secretary role from uploading a table report', async () => {
        await upload(s.colleague, pdf(), 'Relatorio.pdf', 'arquivo', 'RELATORIO_MESA').expect(403);
      });

      it('rejects a second table report from the secretary with a conflict', async () => {
        await assignTableSecretary();
        await upload(s.student, pdf(), 'Relatorio.pdf', 'arquivo', 'RELATORIO_MESA').expect(201);
        const duplicate = await upload(
          s.student,
          pdf(),
          'Outro_Relatorio.pdf',
          'arquivo',
          'RELATORIO_MESA',
        ).expect(409);
        expect((duplicate.body as ErrorBody).message).toBe(
          'Esta sessão já possui um relatório de mesa.',
        );
      });

      it('still accepts session attachments once the table report exists', async () => {
        await assignTableSecretary();
        await upload(s.student, pdf(), 'Relatorio.pdf', 'arquivo', 'RELATORIO_MESA').expect(201);
        await upload(s.student, pdf(), 'Anexo.pdf', 'arquivo', 'ANEXO_SESSAO').expect(201);
      });

      it('serializes concurrent table report uploads so only one is accepted', async () => {
        await assignTableSecretary();
        const responses = await Promise.all([
          upload(s.student, pdf(), 'Relatorio_A.pdf', 'arquivo', 'RELATORIO_MESA'),
          upload(s.student, pdf(64), 'Relatorio_B.pdf', 'arquivo', 'RELATORIO_MESA'),
        ]);

        expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
        const list = (await api(app, s.tutor).get(s.attachmentsPath).expect(200))
          .body as AttachmentBody[];
        expect(list.filter((attachment) => attachment.categoria === 'RELATORIO_MESA')).toHaveLength(
          1,
        );
      });
    });

    describe('attachment category', () => {
      const rerunCategoryMigrationWithLegacyRow = async () => {
        const migration = new AddAttachmentCategory1793600000000();
        const queryRunner = dataSource.createQueryRunner();
        try {
          await migration.down(queryRunner);
          await queryRunner.query(
            `INSERT INTO session_attachments (session_id, uploaded_by, file_name, mime_type, size_bytes, content)
             VALUES ($1, $2, 'Legado.pdf', 'application/pdf', $3, $4);`,
            [s.sessionId, s.tutor.id, pdf().length, pdf()],
          );
          await migration.up(queryRunner);
        } finally {
          await queryRunner.release();
        }
      };

      it('does not infer category from the file name', async () => {
        const uploaded = (
          await upload(
            s.tutor,
            pdf(),
            'Relatorio_Mesa_Final.pdf',
            'arquivo',
            'ANEXO_SESSAO',
          ).expect(201)
        ).body as AttachmentBody;

        expect(uploaded.categoria).toBe('ANEXO_SESSAO');
      });

      it('backfills legacy rows as ANEXO_SESSAO when the category migration runs', async () => {
        await rerunCategoryMigrationWithLegacyRow();

        const list = (await api(app, s.student).get(s.attachmentsPath).expect(200))
          .body as AttachmentBody[];
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({
          nomeArquivo: 'Legado.pdf',
          categoria: 'ANEXO_SESSAO',
        });
      });

      it('rejects attachment rows without category once the category migration ran', async () => {
        await rerunCategoryMigrationWithLegacyRow();

        await expect(
          dataSource.query(
            `INSERT INTO session_attachments (session_id, uploaded_by, file_name, mime_type, size_bytes, content)
             VALUES ($1, $2, 'SemCategoria.pdf', 'application/pdf', $3, $4);`,
            [s.sessionId, s.tutor.id, pdf().length, pdf()],
          ),
        ).rejects.toThrow();
      });

      it('rejects missing category even when file name suggests a board report', async () => {
        const missing = await upload(
          s.student,
          pdf(),
          'relatorio_mesa.pdf',
          'arquivo',
          null,
        ).expect(400);
        expect((missing.body as ErrorBody).message).toBe(
          'A categoria deve ser "RELATORIO_MESA" ou "ANEXO_SESSAO".',
        );
      });

      it.each(['', ' ', 'relatorio_mesa', 'anexo_sessao', 'OUTRA_CATEGORIA', 'toString'])(
        'rejects invalid category %j',
        async (invalidCategory) => {
          const invalid = await upload(
            s.student,
            pdf(),
            'relatorio_mesa.pdf',
            'arquivo',
            invalidCategory,
          ).expect(400);
          expect((invalid.body as ErrorBody).message).toBe(
            'A categoria deve ser "RELATORIO_MESA" ou "ANEXO_SESSAO".',
          );
        },
      );
    });

    describe('upload validation', () => {
      it('rejects a file that is not a PDF', async () => {
        const response = await upload(
          s.student,
          Buffer.from('PK\u0003\u0004 docx'),
          'trabalho.pdf',
        ).expect(400);

        expect((response.body as ErrorBody).message).toContain('Envie um arquivo PDF.');
      });

      it('rejects a PDF above 10 MB before reaching the database', async () => {
        const response = await upload(s.student, pdf(MAX_BYTES)).expect(413);

        expect((response.body as ErrorBody).message).toBe('O arquivo deve ter no máximo 10 MB.');
      });

      it('asks for the file when the form has none', async () => {
        const response = await multipart(s.student).field('categoria', 'ANEXO_SESSAO').expect(400);

        expect((response.body as ErrorBody).message).toBe(
          'Envie um arquivo PDF no campo "arquivo".',
        );
      });

      it('rejects a file sent under another field name', async () => {
        await upload(s.student, pdf(), 'Relatório.pdf', 'pdf').expect(400);
      });

      it('keeps a student who is not enrolled from uploading or listing', async () => {
        await upload(s.stranger, pdf()).expect(403);
        await upload(s.stranger, pdf(), 'Relatório.pdf', 'arquivo', null).expect(403);
        await api(app, s.stranger).get(s.attachmentsPath).expect(403);
      });
    });
  });

  describe('downloading', () => {
    it('returns the stored bytes with the original file name', async () => {
      const content = pdf(128);
      const { id } = (await upload(s.student, content).expect(201)).body as AttachmentBody;

      const response = await api(app, s.tutor)
        .get(`${s.attachmentsPath}/${id}`)
        .buffer(true)
        .parse(pdfParser)
        .expect(200);

      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.headers['content-disposition']).toContain(
        `filename*=UTF-8''${encodeURIComponent('Relatório Parcial.pdf')}`,
      );
      expect((response.body as Buffer).equals(content)).toBe(true);
    });

    it('downloads a RELATORIO_MESA attachment', async () => {
      const content = pdf(96);
      await assignTableSecretary();
      const { id } = (
        await upload(s.student, content, 'Relatório Mesa.pdf', 'arquivo', 'RELATORIO_MESA').expect(
          201,
        )
      ).body as AttachmentBody;

      const response = await api(app, s.colleague)
        .get(`${s.attachmentsPath}/${id}`)
        .buffer(true)
        .parse(pdfParser)
        .expect(200);

      expect(response.headers['content-type']).toBe('application/pdf');
      expect((response.body as Buffer).equals(content)).toBe(true);
    });

    it('keeps a student who is not enrolled from downloading', async () => {
      const { id } = (await upload(s.student, pdf()).expect(201)).body as AttachmentBody;

      await api(app, s.stranger).get(`${s.attachmentsPath}/${id}`).expect(403);
    });

    it('answers 404 for an attachment that does not exist', async () => {
      await api(app, s.student)
        .get(`${s.attachmentsPath}/00000000-0000-4000-8000-000000000000`)
        .expect(404);
    });
  });

  describe('deleting', () => {
    describe('attachments sent by members', () => {
      const sendAs = async (user: TestUser) =>
        ((await upload(user, pdf()).expect(201)).body as AttachmentBody).id;

      it('lets a student delete an attachment they sent', async () => {
        const id = await sendAs(s.student);

        await api(app, s.student).delete(`${s.attachmentsPath}/${id}`).expect(204);

        const list = await api(app, s.tutor).get(s.attachmentsPath).expect(200);
        expect(list.body).toEqual([]);
      });

      it('keeps a student from deleting an attachment sent by the tutor', async () => {
        const id = await sendAs(s.tutor);

        const response = await api(app, s.student).delete(`${s.attachmentsPath}/${id}`).expect(403);

        expect((response.body as ErrorBody).message).toBe(
          'Você só pode excluir os anexos que você enviou.',
        );
      });

      it('lets the tutor delete an attachment sent by a student', async () => {
        const id = await sendAs(s.student);

        await api(app, s.tutor).delete(`${s.attachmentsPath}/${id}`).expect(204);
        await api(app, s.tutor).get(`${s.attachmentsPath}/${id}`).expect(404);
      });

      it('keeps a student who is not enrolled from deleting', async () => {
        const id = await sendAs(s.student);

        await api(app, s.stranger).delete(`${s.attachmentsPath}/${id}`).expect(403);
      });
    });

    describe('deleting a table report', () => {
      let reportId: string;

      beforeEach(async () => {
        await assignTableSecretary();
        reportId = (
          (
            await upload(
              s.student,
              pdf(),
              'Relatório Mesa.pdf',
              'arquivo',
              'RELATORIO_MESA',
            ).expect(201)
          ).body as AttachmentBody
        ).id;
      });

      it('keeps the tutor from deleting the table report', async () => {
        await api(app, s.tutor).delete(`${s.attachmentsPath}/${reportId}`).expect(403);
      });

      it('keeps a student without the secretary role from deleting the table report', async () => {
        await api(app, s.colleague).delete(`${s.attachmentsPath}/${reportId}`).expect(403);
      });

      it('keeps the former secretary from deleting the table report after the role moves', async () => {
        await assignTableSecretary(s.colleague);

        await api(app, s.student).delete(`${s.attachmentsPath}/${reportId}`).expect(403);
      });

      it('lets the current table secretary delete the table report', async () => {
        await assignTableSecretary(s.colleague);

        await api(app, s.colleague).delete(`${s.attachmentsPath}/${reportId}`).expect(204);
        await api(app, s.tutor).get(`${s.attachmentsPath}/${reportId}`).expect(404);
      });
    });
  });
});
