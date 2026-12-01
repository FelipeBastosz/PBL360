import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { SYSTEM_TABLE_IDS } from '@/performance-tables/domain/entities/system-performance-tables';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase, insertUser, type TestUser } from './helpers/fixtures';
import { UserType } from '@/users/domain/enums/user-type.enum';

interface TableBody {
  id: string;
  nome: string;
  professorId: string | null;
  isDefault: boolean;
  criterios: Array<{ id: string; nome: string; peso: number; notaMaxima: number }>;
}

interface Scenario {
  tutor: TestUser;
  student: TestUser;
  roomId: string;
  sessionsPath: string;
}

interface Assignment {
  tableId: string;
  automatic: boolean;
}

const seedScenario = async (app: INestApplication, db: DataSource): Promise<Scenario> => {
  const tutor = await insertUser(app, db, 'defaults@uefs.br');
  const student = await insertUser(app, db, 'student@discente.uefs.br', UserType.STUDENT);
  const [room] = await db.query<[{ id: string }]>(
    `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
     VALUES ($1, 'Sala', 'EXA123', 'DEF34200', '2026.2', TRUE) RETURNING id;`,
    [tutor.id],
  );
  await db.query('INSERT INTO room_students (room_id, student_id) VALUES ($1, $2);', [
    room.id,
    student.id,
  ]);
  const [problem] = await db.query<[{ id: string }]>(
    `INSERT INTO problems (room_id, title, order_index, created_by)
     VALUES ($1, 'Problema', 1, $2) RETURNING id;`,
    [room.id, tutor.id],
  );
  return {
    tutor,
    student,
    roomId: room.id,
    sessionsPath: `/salas/${room.id}/problemas/${problem.id}/sessoes`,
  };
};

const fetchTable = async (app: INestApplication, user: TestUser, id: string) =>
  (await api(app, user).get(`/tabelas-desempenho/${id}`).expect(200)).body as TableBody;

const MOVED_EARLIER = { titulo: 'Anterior', descricao: null, data: '09-11-2099' };

describe('System performance tables (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let s: Scenario;

  const create = async (date: string) => {
    const response = await api(app, s.tutor)
      .post(s.sessionsPath, { titulo: 'Sessão', descricao: null, data: date })
      .expect(201);
    return (response.body as { id: string }).id;
  };

  const assignment = async (id: string) => {
    const [row] = await db.query<[Assignment]>(
      'SELECT performance_table_id AS "tableId", uses_default_table AS automatic FROM sessions WHERE id = $1;',
      [id],
    );
    return row;
  };

  beforeAll(async () => {
    const fixture = await createTestApp();
    app = fixture.app;
    db = fixture.moduleRef.get(DataSource);
  });

  afterAll(async () => {
    try {
      await cleanDatabase(db);
    } finally {
      await app.close();
    }
  });

  beforeEach(async () => {
    await cleanDatabase(db);
    s = await seedScenario(app, db);
  }, 30000);

  describe('shared defaults', () => {
    it('lists exactly the two shared default tables', async () => {
      const response = await api(app, s.tutor).get('/tabelas-desempenho').expect(200);
      expect((response.body as TableBody[]).map((table) => table.nome).sort()).toEqual([
        'Padrão',
        'Padrão da 1ª sessão',
      ]);
    });

    it.each([
      [SYSTEM_TABLE_IDS.standard, [4, 4, 2]],
      [SYSTEM_TABLE_IDS.firstSession, [8, 2]],
    ])('exposes %s without owner with weights %j on a ten point scale', async (id, weights) => {
      const table = await fetchTable(app, s.tutor, id);
      expect({
        professorId: table.professorId,
        pesos: table.criterios.map((criterion) => criterion.peso),
        notasMaximas: table.criterios.map((criterion) => criterion.notaMaxima),
      }).toEqual({ professorId: null, pesos: weights, notasMaximas: weights.map(() => 10) });
    });
  });

  describe('automatic assignment', () => {
    it('assigns the first-session table to the earliest session', async () => {
      const first = await create('10-11-2099');
      await create('11-11-2099');
      expect(await assignment(first)).toEqual({
        tableId: SYSTEM_TABLE_IDS.firstSession,
        automatic: true,
      });
    });

    it('assigns the standard table to the second session', async () => {
      await create('10-11-2099');
      const second = await create('11-11-2099');
      expect(await assignment(second)).toEqual({
        tableId: SYSTEM_TABLE_IDS.standard,
        automatic: true,
      });
    });

    it('gives the first two sessions the same 70/30 formula', async () => {
      const first = await create('10-11-2099');
      const second = await create('11-11-2099');
      const formulas = await db.query<Array<{ sessionId: string; type: string; weight: string }>>(
        `SELECT f.session_id AS "sessionId", fc.type, fc.weight FROM formulas f
         JOIN formula_components fc ON fc.formula_id = f.id WHERE f.session_id IN ($1, $2) AND f.active = TRUE;`,
        [first, second],
      );
      const componentsOf = (id: string) =>
        formulas
          .filter((row) => row.sessionId === id)
          .map((row) => [row.type, Number(row.weight)])
          .sort();
      expect([componentsOf(first), componentsOf(second)]).toEqual([
        [
          ['CRITERIOS', 70],
          ['PAPEL', 30],
        ],
        [
          ['CRITERIOS', 70],
          ['PAPEL', 30],
        ],
      ]);
    });

    it('moves the first-session table to a session created with an earlier date', async () => {
      const later = await create('11-11-2099');
      const earlier = await create('10-11-2099');
      expect((await assignment(later)).tableId).toBe(SYSTEM_TABLE_IDS.standard);
      expect((await assignment(earlier)).tableId).toBe(SYSTEM_TABLE_IDS.firstSession);
    });

    it('reassigns automatic tables when a session date moves before the others', async () => {
      const later = await create('11-11-2099');
      const earlier = await create('10-11-2099');
      await api(app, s.tutor).put(`${s.sessionsPath}/${later}`, MOVED_EARLIER).expect(200);
      expect((await assignment(later)).tableId).toBe(SYSTEM_TABLE_IDS.firstSession);
      expect((await assignment(earlier)).tableId).toBe(SYSTEM_TABLE_IDS.standard);
    });

    it('does not reassign tables after a draft evaluation exists', async () => {
      const first = await create('10-11-2099');
      const second = await create('11-11-2099');
      await api(app, s.tutor)
        .put(`/sessoes/${first}/avaliacoes/${s.student.id}`, { itens: [], enviar: false })
        .expect(200);
      await api(app, s.tutor).put(`${s.sessionsPath}/${second}`, MOVED_EARLIER).expect(200);
      expect((await assignment(first)).tableId).toBe(SYSTEM_TABLE_IDS.firstSession);
      expect((await assignment(second)).tableId).toBe(SYSTEM_TABLE_IDS.standard);
    });
  });

  describe.each([SYSTEM_TABLE_IDS.standard, SYSTEM_TABLE_IDS.firstSession])(
    'explicit selection of %s on a session',
    (sourceId) => {
      let first: string;
      let second: string;
      let selected: Assignment;

      beforeEach(async () => {
        first = await create('10-11-2099');
        second = await create('11-11-2099');
        await api(app, s.tutor).put(`/sessoes/${first}/tabela`, { tabelaId: sourceId }).expect(200);
        selected = await assignment(first);
      });

      it('detaches the session from automatic assignment with a table of its own', () => {
        expect(selected.automatic).toBe(false);
        expect(selected.tableId).not.toBe(sourceId);
      });

      it('stores the selected table as a session copy owned by the tutor in the room', async () => {
        const [copy] = await db.query<
          Array<{
            tutorId: string;
            roomId: string;
            sourceId: string;
            isDefault: boolean;
            isSessionCopy: boolean;
          }>
        >(
          `SELECT tutor_id AS "tutorId", room_id AS "roomId", source_table_id AS "sourceId",
                is_default AS "isDefault", is_session_copy AS "isSessionCopy"
           FROM performance_tables WHERE id = $1;`,
          [selected.tableId],
        );
        expect(copy).toEqual({
          tutorId: s.tutor.id,
          roomId: s.roomId,
          sourceId,
          isDefault: false,
          isSessionCopy: true,
        });
      });

      it('copies the criteria names with their weights from the source', async () => {
        const source = await fetchTable(app, s.tutor, sourceId);
        const copied = await fetchTable(app, s.tutor, selected.tableId);
        expect(copied.criterios.map(({ nome, peso }) => ({ nome, peso }))).toEqual(
          source.criterios.map(({ nome, peso }) => ({ nome, peso })),
        );
      });

      it('gives the copied criteria identifiers of their own', async () => {
        const source = await fetchTable(app, s.tutor, sourceId);
        const copied = await fetchTable(app, s.tutor, selected.tableId);
        expect(
          copied.criterios.every(
            (criterion) => !source.criterios.some((original) => original.id === criterion.id),
          ),
        ).toBe(true);
      });

      it('preserves the explicit copy when dates are reordered', async () => {
        await api(app, s.tutor).put(`${s.sessionsPath}/${second}`, MOVED_EARLIER).expect(200);
        expect(await assignment(first)).toEqual(selected);
        expect((await assignment(second)).tableId).toBe(SYSTEM_TABLE_IDS.firstSession);
      });
    },
  );

  describe('copying a default table', () => {
    let source: TableBody;

    const copyDefault = async () =>
      (
        await api(app, s.tutor)
          .post(`/tabelas-desempenho/${source.id}/copias`, { nome: 'Meu barema', salaId: s.roomId })
          .expect(201)
      ).body as TableBody;

    const originalChanges = () => ({
      nome: 'Outro nome',
      criterios: source.criterios.map((criterion, i) => ({
        id: criterion.id,
        nome: criterion.nome,
        peso: criterion.peso,
        ordem: i + 1,
      })),
    });

    const sessionEdition = () => ({
      escopo: 'TODAS',
      criterios: source.criterios.map(({ id, nome, peso }) => ({ id, nome, peso })),
    });

    beforeEach(async () => {
      source = await fetchTable(app, s.tutor, SYSTEM_TABLE_IDS.standard);
    });

    it('creates a non-default copy owned by the tutor under a new id', async () => {
      const copy = await copyDefault();
      expect(copy).toMatchObject({ nome: 'Meu barema', professorId: s.tutor.id, isDefault: false });
      expect(copy.id).not.toBe(source.id);
    });

    it('gives the copy criteria identifiers independent from the default', async () => {
      const copy = await copyDefault();
      expect(
        copy.criterios.every(
          (criterion) => !source.criterios.some((old) => old.id === criterion.id),
        ),
      ).toBe(true);
    });

    it('lets the tutor edit the copy', async () => {
      const copy = await copyDefault();
      await api(app, s.tutor)
        .put(`/tabelas-desempenho/${copy.id}`, {
          nome: 'Barema personalizado',
          criterios: copy.criterios.map((criterion, index) => ({
            id: criterion.id,
            nome: criterion.nome,
            peso: criterion.peso,
            ordem: index + 1,
          })),
        })
        .expect(200);
    });

    it('forbids editing the original default', async () => {
      await api(app, s.tutor)
        .put(`/tabelas-desempenho/${source.id}`, originalChanges())
        .expect(403);
    });

    it('forbids deleting the original default', async () => {
      await api(app, s.tutor).delete(`/tabelas-desempenho/${source.id}`).expect(403);
    });

    it('forbids students from copying a default', async () => {
      await api(app, s.student).post(`/tabelas-desempenho/${source.id}/copias`).expect(403);
    });

    it('forbids editing the default criteria through a session', async () => {
      const session = await create('10-11-2099');
      await api(app, s.tutor)
        .put(`/sessoes/${session}/tabela/edicao`, sessionEdition())
        .expect(403);
    });

    it('keeps the default criteria unchanged after the blocked attempts', async () => {
      await copyDefault();
      await api(app, s.tutor).put(`/tabelas-desempenho/${source.id}`, originalChanges());
      await api(app, s.tutor).delete(`/tabelas-desempenho/${source.id}`);
      await api(app, s.student).post(`/tabelas-desempenho/${source.id}/copias`);
      const session = await create('10-11-2099');
      await api(app, s.tutor).put(`/sessoes/${session}/tabela/edicao`, sessionEdition());
      const after = await fetchTable(app, s.tutor, source.id);
      expect(after.criterios).toEqual(source.criterios);
    });
  });

  describe('documentation', () => {
    it('documents the created response of the copy endpoint', async () => {
      const doc = (await api(app).get('/docs/json').expect(200)).body as OpenAPIObject;
      expect(
        doc.paths['/api/tabelas-desempenho/{id}/copias']?.post?.responses['201'],
      ).toBeDefined();
    });

    it('documents the table owner as nullable for system tables', async () => {
      const doc = (await api(app).get('/docs/json').expect(200)).body as OpenAPIObject;
      expect(doc.components?.schemas?.PerformanceTableResponseDto).toMatchObject({
        properties: { professorId: { nullable: true } },
      });
    });
  });
});
