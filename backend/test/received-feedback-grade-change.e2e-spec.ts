import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { ReceivedFeedbackResponseDto } from '@/feedbacks/application/dtos/received-feedback-response.dto';
import type { ReceivedProblemFeedbacksResponseDto } from '@/feedbacks/application/dtos/received-problem-feedbacks-response.dto';
import { createTestApp } from './helpers/create-test-app';
import { api, cleanDatabase, type TestUser } from './helpers/fixtures';
import {
  createFeedbackGradeFixture,
  evaluationItems,
  type FeedbackGradeFixture,
} from './helpers/received-feedback-grade-fixtures';

describe('Session grade change justification in received feedbacks (e2e)', () => {
  let app: INestApplication, db: DataSource, fixture: FeedbackGradeFixture;
  const save = (
    send: boolean,
    first: number,
    second: number,
    justification?: string,
    student: TestUser = fixture.student,
  ) =>
    api(app, fixture.tutor)
      .put(`/sessoes/${fixture.sessionId}/avaliacoes/${student.id}`, {
        itens: evaluationItems(fixture, first, second),
        enviar: send,
        ...(justification ? { justificativa: justification } : {}),
      })
      .expect(200);
  const readProblem = async (student: TestUser = fixture.student) => {
    const response = await api(app, student)
      .get(`/minhas-salas/${fixture.roomId}/problemas/${fixture.problemId}/feedbacks`)
      .expect(200);
    const body = response.body as ReceivedProblemFeedbacksResponseDto;
    return body.sessoes.find((session) => session.sessaoId === fixture.sessionId)!;
  };
  const readSession = async () => {
    const response = await api(app, fixture.student)
      .get(`/sessoes/${fixture.sessionId}/meu-feedback`)
      .expect(200);
    return response.body as ReceivedFeedbackResponseDto;
  };
  const insertPeerAdjustment = (justification: string, at: string) =>
    db.query(
      `INSERT INTO grade_adjustments
         (session_id, student_id, type, previous_value, new_value, justification, created_by, created_at)
       VALUES ($1, $2, 'PEER_ASSESSMENT', 7, 8, $3, $4, $5)`,
      [fixture.sessionId, fixture.student.id, justification, fixture.tutor.id, at],
    );

  beforeAll(async () => {
    const created = await createTestApp();
    app = created.app;
    db = created.moduleRef.get(DataSource);
  }, 30000);
  afterAll(async () => {
    if (db) await cleanDatabase(db);
    if (app) await app.close();
  }, 30000);
  beforeEach(async () => {
    await cleanDatabase(db);
    fixture = await createFeedbackGradeFixture(app, db);
    await api(app, fixture.tutor)
      .put(`/sessoes/${fixture.sessionId}/alunos/${fixture.student.id}/feedback`, {
        texto: 'Feedback da primeira sessão.',
      })
      .expect(200);
  });

  it('returns a null change when the released grade was never adjusted', async () => {
    await save(true, 7, 9);
    expect(await readProblem()).toMatchObject({ alteracaoNota: null });
    expect(await readSession()).toMatchObject({ nota: 8.5, alteracaoNota: null });
  });

  it('returns the justification and date of a criterion adjustment on both routes', async () => {
    await save(true, 7, 9);
    await save(true, 8, 10, 'Correção após revisão da avaliação.');
    const session = await readProblem();
    expect(session.feedback?.nota).toBe(9.5);
    expect(session.alteracaoNota).toMatchObject({
      justificativa: 'Correção após revisão da avaliação.',
    });
    expect(new Date(session.alteracaoNota!.alteradaEm).getTime()).not.toBeNaN();
    expect((await readSession()).alteracaoNota).toEqual(session.alteracaoNota);
  });

  it('shows the justification on a grade-only session without written feedback', async () => {
    await db.query('DELETE FROM feedback WHERE sessao_id = $1 AND destinatario_id = $2', [
      fixture.sessionId,
      fixture.student.id,
    ]);
    await save(true, 7, 9);
    await save(true, 8, 10, 'Nota revista sem comentário escrito.');
    const session = await readProblem();
    expect(session.feedback).toMatchObject({ texto: null, nota: 9.5 });
    expect(session.alteracaoNota?.justificativa).toBe('Nota revista sem comentário escrito.');
    expect(await readSession()).toMatchObject({
      texto: null,
      nota: 9.5,
      alteracaoNota: { justificativa: 'Nota revista sem comentário escrito.' },
    });
  });

  it('keeps only the most recent change across adjustment sources and after reloading', async () => {
    await save(true, 7, 9);
    await save(true, 8, 10, 'Primeira revisão dos critérios.');
    expect((await readProblem()).alteracaoNota?.justificativa).toBe(
      'Primeira revisão dos critérios.',
    );
    await insertPeerAdjustment('Ajuste posterior da nota de pares.', '2099-12-31T12:00:00Z');
    const reloaded = await readProblem();
    expect(reloaded.alteracaoNota).toEqual({
      justificativa: 'Ajuste posterior da nota de pares.',
      alteradaEm: '2099-12-31T12:00:00.000Z',
    });
  });

  it('hides the change while the session grade is not released', async () => {
    await save(false, 7, 9);
    await db.query(
      `INSERT INTO grade_adjustments
         (evaluation_item_id, previous_value, new_value, justification, created_by)
       SELECT ei.id, 7, 8, 'Ajuste antes da liberação.', $3
         FROM evaluation_items ei JOIN evaluations e ON e.id = ei.evaluation_id
        WHERE e.session_id = $1 AND e.student_id = $2 AND e.type = 'TUTOR_SESSION'
        LIMIT 1`,
      [fixture.sessionId, fixture.student.id, fixture.tutor.id],
    );
    expect(await readProblem()).toMatchObject({ feedback: null, alteracaoNota: null });
  });

  it('shows the justification of an adjustment that releases the peer grade', async () => {
    await save(false, 7, 9);
    await insertPeerAdjustment('Ajuste da nota de pares.', '2099-12-31T12:00:00Z');
    expect(await readProblem()).toMatchObject({
      nota: 8,
      alteracaoNota: { justificativa: 'Ajuste da nota de pares.' },
    });
  });

  it("never exposes another student's justification", async () => {
    await save(true, 7, 9);
    await save(true, 7, 9, undefined, fixture.colleague);
    await save(true, 8, 10, 'Justificativa do colega.', fixture.colleague);
    expect((await readProblem()).alteracaoNota).toBeNull();
    expect((await readProblem(fixture.colleague)).alteracaoNota?.justificativa).toBe(
      'Justificativa do colega.',
    );
  });

  const insertDecidedPokerRound = async (finalGrade: number, justification: string) => {
    const [poker] = await db.query<[{ id: string }]>(
      `INSERT INTO poker_sessions (session_id, anonymous, order_mode, status, created_by)
       VALUES ($1, false, 'MANUAL', 'CLOSED', $2) RETURNING id`,
      [fixture.sessionId, fixture.tutor.id],
    );
    await db.query(
      `INSERT INTO poker_rounds (poker_id, student_id, round_number, status, seats, average,
         final_grade, adjusted, justification, decided_by, decided_at)
       VALUES ($1, $2, 1, 'DECIDED', '[]', 7, $3, true, $4, $5, '2099-12-31T12:00:00Z')`,
      [poker.id, fixture.student.id, finalGrade, justification, fixture.tutor.id],
    );
  };

  it('shows the justification of a Planning Poker round decided with a tutor grade', async () => {
    await save(true, 7, 9);
    await insertDecidedPokerRound(9, 'Reajuste após a rodada de votos.');
    expect((await readProblem()).alteracaoNota).toEqual({
      justificativa: 'Reajuste após a rodada de votos.',
      alteradaEm: '2099-12-31T12:00:00.000Z',
    });
  });

  it('ignores a Planning Poker readjustment that keeps the vote average', async () => {
    await save(true, 7, 9);
    await insertDecidedPokerRound(7, 'Reajuste que manteve a média dos votos.');
    expect((await readProblem()).alteracaoNota).toBeNull();
  });
});
