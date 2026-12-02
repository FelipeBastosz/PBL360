import { afterEach, describe, expect, it } from 'vitest';
import { stub } from '@/testing/stub';
import { describeRequest, lastRequest, mockApi, restoreApi } from '@/testing/apiAdapter';
import { observationService } from './observation.service';

type Case = [
  name: string,
  call: () => Promise<unknown>,
  method: string,
  url: string,
  body?: unknown,
];

const cases: Case[] = [
  ['listTags', () => observationService.listTags(), 'get', '/marcacoes'],
  [
    'createTag',
    () => observationService.createTag('Pontual'),
    'post',
    '/marcacoes',
    { nome: 'Pontual' },
  ],
  [
    'renameTag',
    () => observationService.renameTag('t1', 'Participativo'),
    'put',
    '/marcacoes/t1',
    { nome: 'Participativo' },
  ],
  ['deleteTag', () => observationService.deleteTag('t1'), 'delete', '/marcacoes/t1'],
  [
    'listStudentObservations',
    () => observationService.listStudentObservations('s1', 'a1'),
    'get',
    '/sessoes/s1/alunos/a1/observacoes',
  ],
  [
    'registerObservation',
    () => observationService.registerObservation('s1', 'a1', stub({ marcacaoIds: ['t1'] })),
    'post',
    '/sessoes/s1/alunos/a1/observacoes',
    { marcacaoIds: ['t1'] },
  ],
  ['undoObservation', () => observationService.undoObservation('o1'), 'delete', '/observacoes/o1'],
  [
    'complementObservation',
    () => observationService.complementObservation('o1', 'Chegou cedo'),
    'patch',
    '/observacoes/o1',
    { texto: 'Chegou cedo' },
  ],
];

describe('observationService', () => {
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

  it('returns the tags sent by the API', async () => {
    mockApi([{ id: 't1', nome: 'Pontual' }]);

    await expect(observationService.listTags()).resolves.toEqual([{ id: 't1', nome: 'Pontual' }]);
  });

  it.each([
    ['deleteTag', () => observationService.deleteTag('t1')],
    ['undoObservation', () => observationService.undoObservation('o1')],
  ])('%s resolves to undefined', async (_name, call) => {
    mockApi({ ignorado: true });

    await expect(call()).resolves.toBeUndefined();
  });
});
