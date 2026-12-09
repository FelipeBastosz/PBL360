import { afterEach, describe, expect, it } from 'vitest';
import { stub } from '@/testing/stub';
import { describeRequest, lastRequest, mockApi, restoreApi } from '@/testing/apiAdapter';
import { evaluationService } from './evaluation.service';

type Case = [
  name: string,
  call: () => Promise<unknown>,
  method: string,
  url: string,
  body?: unknown,
  params?: unknown,
];

const cases: Case[] = [
  ['listBySession', () => evaluationService.listBySession('s1'), 'get', '/sessoes/s1/avaliacoes'],
  [
    'getProblemCriteria',
    () => evaluationService.getProblemCriteria('r1', 'p1'),
    'get',
    '/salas/r1/problemas/p1/criterios',
  ],
  [
    'getEvaluation',
    () => evaluationService.getEvaluation('s1', 'a1'),
    'get',
    '/sessoes/s1/avaliacoes/a1',
  ],
  [
    'saveEvaluation',
    () => evaluationService.saveEvaluation('s1', 'a1', stub({ itens: [] })),
    'put',
    '/sessoes/s1/avaliacoes/a1',
    { itens: [] },
  ],
  [
    'getFeedback',
    () => evaluationService.getFeedback('s1', 'a1'),
    'get',
    '/sessoes/s1/alunos/a1/feedback',
  ],
  [
    'saveFeedback',
    () => evaluationService.saveFeedback('s1', 'a1', 'Ótimo'),
    'put',
    '/sessoes/s1/alunos/a1/feedback',
    { texto: 'Ótimo' },
  ],
  [
    'adjustSelfAssessment',
    () => evaluationService.adjustSelfAssessment('s1', 'a1', stub({ itens: [] })),
    'post',
    '/sessoes/s1/autoavaliacoes/a1/ajustes',
    { itens: [] },
  ],
  [
    'getSelfAssessmentAdjustments without target',
    () => evaluationService.getSelfAssessmentAdjustments('s1', 'a1'),
    'get',
    '/sessoes/s1/autoavaliacoes/a1/ajustes',
  ],
  [
    'getSelfAssessmentAdjustments with target',
    () => evaluationService.getSelfAssessmentAdjustments('s1', 'a1', stub('NOTA')),
    'get',
    '/sessoes/s1/autoavaliacoes/a1/ajustes',
    undefined,
    { tipo: 'NOTA' },
  ],
  [
    'getMyEvaluationsSummary',
    () => evaluationService.getMyEvaluationsSummary('s1'),
    'get',
    '/sessoes/s1/minhas-avaliacoes',
  ],
  [
    'getSelfAssessment',
    () => evaluationService.getSelfAssessment('s1'),
    'get',
    '/sessoes/s1/autoavaliacao',
  ],
  [
    'saveSelfAssessment',
    () => evaluationService.saveSelfAssessment('s1', stub({ itens: [] })),
    'put',
    '/sessoes/s1/autoavaliacao',
    { itens: [] },
  ],
  ['listSessionPeers', () => evaluationService.listSessionPeers('s1'), 'get', '/sessoes/s1/pares'],
  [
    'getPeerEvaluation',
    () => evaluationService.getPeerEvaluation('s1', 'p1'),
    'get',
    '/sessoes/s1/pares/p1',
  ],
  [
    'savePeerEvaluation',
    () => evaluationService.savePeerEvaluation('s1', 'p1', stub({ itens: [] })),
    'put',
    '/sessoes/s1/pares/p1',
    { itens: [] },
  ],
];

describe('evaluationService requests', () => {
  afterEach(restoreApi);

  it.each(cases)('%s', async (_name, call, method, url, body, params) => {
    const adapter = mockApi();

    await call();

    expect(describeRequest(lastRequest(adapter))).toEqual({ method, url, body, params });
  });

  it('returns the data sent by the API', async () => {
    mockApi({ id: 'e1' });

    await expect(evaluationService.getEvaluation('s1', 'a1')).resolves.toEqual({ id: 'e1' });
  });

  it('reports an empty feedback response as null', async () => {
    mockApi('');

    await expect(evaluationService.getFeedback('s1', 'a1')).resolves.toBeNull();
  });

  it('reports a missing saved feedback as null', async () => {
    mockApi(null);

    await expect(evaluationService.saveFeedback('s1', 'a1', '')).resolves.toBeNull();
  });
});
