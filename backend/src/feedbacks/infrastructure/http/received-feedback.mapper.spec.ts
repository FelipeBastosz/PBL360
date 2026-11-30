import { toReceivedFeedbackResponse, toReceivedProblemResponse } from './received-feedback.mapper';

describe('Received feedback responses', () => {
  const feedback = {
    id: 'feedback',
    author: { id: 'tutor', name: 'Tutor' },
    text: 'Texto',
    createdAt: new Date(),
    editedAt: null,
    isNew: true,
    score: 9,
    sessionScore: 10,
    items: [{ score: 10 }],
  };

  it('exposes only the public feedback fields, without criterion scores', () => {
    expect(toReceivedFeedbackResponse(feedback)).toEqual({
      id: 'feedback',
      autor: { id: 'tutor', nome: 'Tutor' },
      texto: 'Texto',
      criadoEm: feedback.createdAt,
      editadoEm: null,
      novo: true,
      nota: 9,
    });
  });

  it('preserves associated scores and feedback types including zero', () => {
    const result = toReceivedProblemResponse({
      finalScore: 0,
      general: { ...feedback, score: 0 },
      sessions: [{ sessionId: 'session', label: 'Sessão', date: '2026-10-01', feedback }],
    });
    expect(result.notaFinal).toBe(0);
    expect(result.geral?.nota).toBe(0);
    expect(result.feedbacks.map(({ tipo, nota }) => ({ tipo, nota }))).toEqual([
      { tipo: 'GERAL', nota: 0 },
      { tipo: 'SESSAO', nota: 9 },
    ]);
    expect(result.sessoes[0]?.feedback?.nota).toBe(9);
    expect(result.sessoes[0]).toMatchObject({
      sessaoId: 'session',
      rotulo: 'Sessão',
      data: '01-10-2026',
    });
  });

  it('preserves unavailable feedback and an empty session list', () => {
    expect(
      toReceivedProblemResponse({
        finalScore: null,
        general: null,
        sessions: [],
      }),
    ).toEqual({
      notaFinal: null,
      feedbacks: [],
      geral: null,
      sessoes: [],
    });
  });

  it('maps grade-only session feedback with null id and null texto', () => {
    const gradeOnly = {
      id: null,
      author: { id: 'tutor', name: 'Tutor' },
      text: null,
      createdAt: feedback.createdAt,
      editedAt: null,
      isNew: false,
      score: 8.5,
    };

    expect(toReceivedFeedbackResponse(gradeOnly)).toEqual({
      id: null,
      autor: { id: 'tutor', nome: 'Tutor' },
      texto: null,
      criadoEm: feedback.createdAt,
      editadoEm: null,
      novo: false,
      nota: 8.5,
    });
  });

  it('maps session component grades when no tutor feedback is available', () => {
    const components = {
      modalidade: 'PARES' as const,
      autoavaliacao: { nota: 7, situacao: 'AVALIADA' },
      pares: { nota: null, situacao: 'PENDENTE', origem: 'PLANNING_POKER' as const },
    };
    const result = toReceivedProblemResponse({
      finalScore: 7,
      general: null,
      sessions: [
        {
          sessionId: 'session-2',
          label: 'Sessão 2',
          date: '2026-10-02',
          feedback: null,
          score: null,
          components,
        },
      ],
    });

    expect(result.sessoes[0]).toMatchObject({
      feedback: null,
      nota: null,
      avaliacoes: components,
    });
    expect(result.feedbacks).toEqual([]);
  });

  it('exposes only the latest grade change of each session', () => {
    const changedAt = new Date('2026-10-02T20:30:00.000Z');
    const gradeChange = { justification: 'Revisão da participação.', changedAt };
    const result = toReceivedProblemResponse({
      finalScore: 9,
      general: feedback,
      sessions: [
        { sessionId: 'changed', label: 'S1', date: '2026-10-01', feedback, gradeChange },
        { sessionId: 'unchanged', label: 'S2', date: '2026-10-02', feedback: null },
      ],
    });
    const expected = { justificativa: 'Revisão da participação.', alteradaEm: changedAt };
    expect(result.sessoes[0]?.alteracaoNota).toEqual(expected);
    expect(result.sessoes[1]?.alteracaoNota).toBeNull();
    expect(result.geral).not.toHaveProperty('alteracaoNota');
    expect(toReceivedFeedbackResponse({ ...feedback, gradeChange }).alteracaoNota).toEqual(
      expected,
    );
    expect(toReceivedFeedbackResponse({ ...feedback, gradeChange: null }).alteracaoNota).toBeNull();
  });
});
