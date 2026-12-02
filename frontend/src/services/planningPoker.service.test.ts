import { afterEach, describe, expect, it } from 'vitest';
import { stub } from '@/testing/stub';
import { describeRequest, lastRequest, mockApi, restoreApi } from '@/testing/apiAdapter';
import { planningPokerService } from './planningPoker.service';

type Case = [
  name: string,
  call: () => Promise<unknown>,
  method: string,
  url: string,
  body?: unknown,
];

const cases: Case[] = [
  ['getState', () => planningPokerService.getState('s1'), 'get', '/sessoes/s1/poker'],
  [
    'getAvailability',
    () => planningPokerService.getAvailability('s1'),
    'get',
    '/sessoes/s1/poker/disponibilidade',
  ],
  [
    'start',
    () => planningPokerService.start('s1', stub({ fila: ['a1'] })),
    'post',
    '/sessoes/s1/poker',
    { fila: ['a1'] },
  ],
  [
    'reorderQueue',
    () => planningPokerService.reorderQueue('s1', ['a2', 'a1']),
    'put',
    '/sessoes/s1/poker/fila',
    { fila: ['a2', 'a1'] },
  ],
  [
    'openRound for a student',
    () => planningPokerService.openRound('s1', 'a1'),
    'post',
    '/sessoes/s1/poker/rodadas',
    { alunoId: 'a1' },
  ],
  [
    'openRound for the next student',
    () => planningPokerService.openRound('s1'),
    'post',
    '/sessoes/s1/poker/rodadas',
    {},
  ],
  [
    'cancelRound',
    () => planningPokerService.cancelRound('s1', 'r1'),
    'delete',
    '/sessoes/s1/poker/rodadas/r1',
  ],
  [
    'vote',
    () => planningPokerService.vote('s1', 'r1', 8),
    'put',
    '/sessoes/s1/poker/rodadas/r1/voto',
    { nota: 8 },
  ],
  [
    'reveal',
    () => planningPokerService.reveal('s1', 'r1'),
    'post',
    '/sessoes/s1/poker/rodadas/r1/revelar',
  ],
  [
    'revote',
    () => planningPokerService.revote('s1', 'r1'),
    'post',
    '/sessoes/s1/poker/rodadas/r1/revotar',
  ],
  [
    'decide',
    () => planningPokerService.decide('s1', 'r1', stub({ nota: 8 })),
    'post',
    '/sessoes/s1/poker/rodadas/r1/decisao',
    { nota: 8 },
  ],
  ['close', () => planningPokerService.close('s1'), 'post', '/sessoes/s1/poker/encerrar'],
];

describe('planningPokerService', () => {
  afterEach(restoreApi);

  it.each(cases)('%s', async (_name, call, method, url, body) => {
    const adapter = mockApi();

    await call();

    expect(describeRequest(lastRequest(adapter))).toEqual({
      method,
      url,
      body,
      params: undefined,
    });
  });

  it('returns the state sent by the API', async () => {
    mockApi({ fila: [] });

    await expect(planningPokerService.getState('s1')).resolves.toEqual({ fila: [] });
  });

  it('resolves to undefined when cancelling a round', async () => {
    mockApi({ ignorado: true });

    await expect(planningPokerService.cancelRound('s1', 'r1')).resolves.toBeUndefined();
  });
});
