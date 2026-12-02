import { afterEach, describe, expect, it } from 'vitest';
import { stub } from '@/testing/stub';
import { describeRequest, lastRequest, mockApi, restoreApi } from '@/testing/apiAdapter';
import { userService } from './user.service';

type Case = [
  name: string,
  call: () => Promise<unknown>,
  method: string,
  url: string,
  body?: unknown,
  params?: unknown,
];

const cases: Case[] = [
  ['getProfile', () => userService.getProfile(), 'get', '/usuarios/meu-perfil'],
  [
    'updateProfile',
    () => userService.updateProfile(stub({ nome: 'Ana' })),
    'patch',
    '/usuarios/meu-perfil',
    { nome: 'Ana' },
  ],
  ['deletePhoto', () => userService.deletePhoto(), 'delete', '/usuarios/minha-foto'],
  [
    'changePassword',
    () => userService.changePassword(stub({ senhaAtual: 'a', novaSenha: 'b' })),
    'patch',
    '/usuarios/minha-senha',
    { senhaAtual: 'a', novaSenha: 'b' },
  ],
  ['getPhoto', () => userService.getPhoto('u1'), 'get', '/usuarios/u1/foto'],
  [
    'searchTutors',
    () => userService.searchTutors('car'),
    'get',
    '/usuarios/professores',
    undefined,
    { busca: 'car' },
  ],
];

describe('userService requests', () => {
  afterEach(restoreApi);

  it.each(cases)('%s', async (_name, call, method, url, body, params) => {
    const adapter = mockApi();

    await call();

    expect(describeRequest(lastRequest(adapter))).toEqual({ method, url, body, params });
  });

  it('requests the photo as a blob', async () => {
    const adapter = mockApi();

    await userService.getPhoto('u1');

    expect(lastRequest(adapter).responseType).toBe('blob');
  });

  it('uploads the photo as multipart form data', async () => {
    const adapter = mockApi();
    const file = new File(['png'], 'foto.png', { type: 'image/png' });

    await userService.uploadPhoto(file);

    const request = lastRequest(adapter);
    expect([request.method, request.url, (request.data as FormData).get('foto')]).toEqual([
      'put',
      '/usuarios/minha-foto',
      file,
    ]);
  });

  it('returns the profile sent by the API', async () => {
    mockApi({ nome: 'Ana' });

    await expect(userService.getProfile()).resolves.toEqual({ nome: 'Ana' });
  });
});
