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

interface HistoryItemBody {
  alunoId: string;
  notaAluno: number | null;
  notaAlunoOriginal: number | null;
  notaPares: number | null;
  avaliacoesPares: number;
  situacaoAjuste: string;
  origem: string | null;
}

interface DetailBody {
  planningPoker: {
    media: number | null;
    notaDecidida: number;
    notaVigente: number;
    ajustadaNaMesa: boolean;
    votos: Array<{ avaliadorId: string | null; nota: number }>;
  } | null;
  ajustes: Array<{ valorAnterior: number; valorNovo: number }>;
}

interface PokerFixture {
  tutor: TestUser;
  ana: TestUser;
  bruno: TestUser;
  carla: TestUser;
  sessionId: string;
}

const seedPokerSession = async (app: INestApplication, db: DataSource): Promise<PokerFixture> => {
  const tutor = await insertUser(app, db, 'history-poker-tutor@uefs.br');
  const ana = await insertUser(app, db, 'hpana001@discente.uefs.br', UserType.STUDENT);
  const bruno = await insertUser(app, db, 'hpbru002@discente.uefs.br', UserType.STUDENT);
  const carla = await insertUser(app, db, 'hpcar003@discente.uefs.br', UserType.STUDENT);
  const [room] = await db.query<[{ id: string }]>(
    `INSERT INTO rooms (tutor_id, name, course_code, room_code, semester, active)
     VALUES ($1, 'Sala histórico poker', 'EXA123', 'HPKR1234', '2026.2', true) RETURNING id;`,
    [tutor.id],
  );
  await db.query('INSERT INTO room_tutors (room_id, tutor_id) VALUES ($1, $2);', [
    room.id,
    tutor.id,
  ]);
  await db.query(
    'INSERT INTO room_students (room_id, student_id) VALUES ($1, $2), ($1, $3), ($1, $4);',
    [room.id, ana.id, bruno.id, carla.id],
  );
  await insertDefaultPerformanceTable(db, tutor.id);
  const [problem] = await db.query<[{ id: string }]>(
    `INSERT INTO problems (room_id, title, order_index, created_by)
     VALUES ($1, 'Problema do histórico', 1, $2) RETURNING id;`,
    [room.id, tutor.id],
  );
  const [session] = await db.query<[{ id: string }]>(
    `INSERT INTO sessions (problem_id, title, date, order_index, status)
     VALUES ($1, 'Sessão poker', '2026-10-12', 1, 'agendada') RETURNING id;`,
    [problem.id],
  );
  await db.query(
    `INSERT INTO attendances (session_id, student_id, recorded_by, status, seat_number)
     VALUES ($1, $2, $5, 'PRESENT', 1), ($1, $3, $5, 'PRESENT', 2), ($1, $4, $5, 'PRESENT', 3);`,
    [session.id, ana.id, bruno.id, carla.id, tutor.id],
  );
  return { tutor, ana, bruno, carla, sessionId: session.id };
};

const pokerPath = (sessionId: string, suffix = '') => `/sessoes/${sessionId}/poker${suffix}`;
const historyPath = (sessionId: string, studentId = '') =>
  `/sessoes/${sessionId}/historico-avaliacoes${studentId ? `/${studentId}` : ''}`;

const adjustPeerGrade = (app: INestApplication, fx: PokerFixture, novaNota: number) =>
  api(app, fx.tutor)
    .post(`/sessoes/${fx.sessionId}/autoavaliacoes/${fx.ana.id}/ajustes`, {
      novaNota,
      justificativa: 'Nota revista após a sessão.',
      tipo: 'PARES',
    })
    .expect(200);

describe('Evaluation history with planning poker (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let fx: PokerFixture;

  const decideRound = async (
    student: TestUser,
    voters: TestUser[],
    vote: number | number[],
    decision: Record<string, unknown> = { acao: 'ACEITAR' },
  ) => {
    const opened = await api(app, fx.tutor)
      .post(pokerPath(fx.sessionId, '/rodadas'), { alunoId: student.id })
      .expect(201);
    const roundId = (opened.body as { rodadaId: string }).rodadaId;
    for (const [index, voter] of voters.entries()) {
      const nota = Array.isArray(vote) ? vote[index] : vote;
      await api(app, voter)
        .put(pokerPath(fx.sessionId, `/rodadas/${roundId}/voto`), { nota })
        .expect(200);
    }
    await api(app, fx.tutor)
      .post(pokerPath(fx.sessionId, `/rodadas/${roundId}/revelar`))
      .expect(200);
    await api(app, fx.tutor)
      .post(pokerPath(fx.sessionId, `/rodadas/${roundId}/decisao`), decision)
      .expect(200);
  };

  const history = async () =>
    (
      (await api(app, fx.tutor).get(historyPath(fx.sessionId)).expect(200)).body as {
        alunos: HistoryItemBody[];
      }
    ).alunos;

  const detailOf = async (student: TestUser) =>
    (await api(app, fx.tutor).get(historyPath(fx.sessionId, student.id)).expect(200))
      .body as DetailBody;

  const startPoker = (anonimo = false) =>
    api(app, fx.tutor).post(pokerPath(fx.sessionId), { anonimo, ordem: 'MANUAL' }).expect(201);

  beforeAll(async () => {
    ({ app } = await createTestApp());
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await cleanDatabase(db);
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase(db);
    fx = await seedPokerSession(app, db);
  });

  describe('history list', () => {
    it('reports each student grade according to the poker decision', async () => {
      await startPoker();
      await decideRound(fx.ana, [fx.bruno, fx.carla], 8);
      await decideRound(fx.bruno, [fx.ana, fx.carla], 6, {
        acao: 'REAJUSTAR',
        nota: 7.5,
        justificativa: 'Participação acima da média do grupo.',
      });

      const items = await history();

      expect(items.find((item) => item.alunoId === fx.ana.id)).toMatchObject({
        notaAluno: null,
        notaAlunoOriginal: null,
        notaPares: 8,
        avaliacoesPares: 2,
        situacaoAjuste: 'SEM_AJUSTE',
        origem: 'PLANNING_POKER',
      });
      expect(items.find((item) => item.alunoId === fx.bruno.id)).toMatchObject({
        notaAlunoOriginal: 6,
        notaPares: 7.5,
        situacaoAjuste: 'AJUSTADA',
        origem: 'PLANNING_POKER',
      });
      expect(items.find((item) => item.alunoId === fx.carla.id)).toMatchObject({
        notaPares: null,
        situacaoAjuste: 'SEM_AJUSTE',
        origem: null,
      });
    });

    it('reflects tutor adjustments on the poker grade in the history list', async () => {
      await startPoker();
      await decideRound(fx.ana, [fx.bruno, fx.carla], 8);
      await adjustPeerGrade(app, fx, 9);
      await adjustPeerGrade(app, fx, 8.5);

      expect((await history()).find((entry) => entry.alunoId === fx.ana.id)).toMatchObject({
        notaAlunoOriginal: 8,
        notaPares: 8.5,
        situacaoAjuste: 'AJUSTADA',
        origem: 'PLANNING_POKER',
      });
    });

    it('averages distinct votes with cents precision', async () => {
      await startPoker();
      await decideRound(fx.ana, [fx.bruno, fx.carla], [7, 8.5]);

      expect((await history()).find((item) => item.alunoId === fx.ana.id)).toMatchObject({
        notaPares: 7.75,
        situacaoAjuste: 'SEM_AJUSTE',
      });
    });

    it('keeps the decided grade as reference for a round without votes adjusted later', async () => {
      await startPoker();
      await decideRound(fx.ana, [], 0, {
        acao: 'REAJUSTAR',
        nota: 7,
        justificativa: 'Decidida pelo tutor sem votos.',
      });
      await adjustPeerGrade(app, fx, 8.5);

      expect((await history()).find((item) => item.alunoId === fx.ana.id)).toMatchObject({
        notaAlunoOriginal: 7,
        notaPares: 8.5,
        avaliacoesPares: 0,
        situacaoAjuste: 'AJUSTADA',
      });
    });
  });

  describe('student detail', () => {
    it('reflects tutor adjustments on the poker grade in the student detail', async () => {
      await startPoker();
      await decideRound(fx.ana, [fx.bruno, fx.carla], 8);
      await adjustPeerGrade(app, fx, 9);
      await adjustPeerGrade(app, fx, 8.5);

      const detail = await detailOf(fx.ana);

      expect(detail.planningPoker).toMatchObject({
        media: 8,
        notaDecidida: 8,
        notaVigente: 8.5,
        ajustadaNaMesa: false,
        votos: [{ nota: 8 }, { nota: 8 }],
      });
      expect(detail.ajustes.map((a) => [a.valorAnterior, a.valorNovo])).toEqual([
        [9, 8.5],
        [8, 9],
      ]);
    });

    it('identifies every voter in a named poker detail', async () => {
      await startPoker();
      await decideRound(fx.ana, [fx.bruno, fx.carla], 8);

      const detail = await detailOf(fx.ana);

      expect(detail.planningPoker?.votos.map((vote) => vote.avaliadorId).sort()).toEqual(
        [fx.bruno.id, fx.carla.id].sort(),
      );
    });

    it('returns no poker detail for a student without a decided round', async () => {
      await startPoker();
      const detail = await detailOf(fx.carla);

      expect(detail.planningPoker).toBeNull();
      expect(detail.ajustes).toEqual([]);
    });

    it('hides voter identities in an anonymous poker detail', async () => {
      await startPoker(true);
      await decideRound(fx.ana, [fx.bruno, fx.carla], [9, 6.5]);

      const detail = await detailOf(fx.ana);
      const serialized = JSON.stringify(detail.planningPoker);

      expect(detail.planningPoker).toMatchObject({
        votos: [
          { avaliadorId: null, nota: 6.5 },
          { avaliadorId: null, nota: 9 },
        ],
      });
      expect(serialized).not.toContain(fx.bruno.id);
      expect(serialized).not.toContain(fx.carla.id);
    });

    it('hides the voting order in an anonymous poker detail', async () => {
      await startPoker(true);
      await decideRound(fx.ana, [fx.bruno, fx.carla], [9, 6.5]);

      const detail = await detailOf(fx.ana);

      expect(JSON.stringify(detail.planningPoker)).not.toContain('votadoEm');
    });
  });

  describe('access control', () => {
    it('forbids a student of the room from reading the history', async () => {
      await startPoker();

      await api(app, fx.ana).get(historyPath(fx.sessionId)).expect(403);
      await api(app, fx.ana).get(historyPath(fx.sessionId, fx.ana.id)).expect(403);
    });

    it('forbids a tutor outside the room from reading the history', async () => {
      await startPoker();
      const outsider = await insertUser(app, db, 'history-poker-outsider@uefs.br');

      await api(app, outsider).get(historyPath(fx.sessionId)).expect(403);
      await api(app, outsider).get(historyPath(fx.sessionId, fx.ana.id)).expect(403);
    });
  });
});
