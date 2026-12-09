import { afterEach, describe, expect, it } from 'vitest';
import { stub } from '@/testing/stub';
import { describeRequest, lastRequest, mockApi, restoreApi } from '@/testing/apiAdapter';
import { authService } from './auth.service';

type Case = [name: string, call: () => Promise<unknown>, url: string, body: unknown];

const cases: Case[] = [
  [
    'login',
    () => authService.login(stub({ email: 'a@uefs.br', senha: 'x' })),
    '/autenticacao/login',
    { email: 'a@uefs.br', senha: 'x' },
  ],
  [
    'verifyEmailCode',
    () => authService.verifyEmailCode(stub({ codigo: '123456' })),
    '/autenticacao/verificar-codigo',
    { codigo: '123456' },
  ],
  [
    'resendVerificationCode',
    () => authService.resendVerificationCode(stub({ email: 'a@uefs.br' })),
    '/autenticacao/reenviar-codigo',
    { email: 'a@uefs.br' },
  ],
  [
    'requestPasswordReset',
    () => authService.requestPasswordReset(stub({ email: 'a@uefs.br' })),
    '/autenticacao/recuperacao-senha',
    { email: 'a@uefs.br' },
  ],
  [
    'validatePasswordResetCode',
    () => authService.validatePasswordResetCode(stub({ codigo: '123456' })),
    '/autenticacao/recuperacao-senha/validar-codigo',
    { codigo: '123456' },
  ],
  [
    'resetPassword',
    () => authService.resetPassword(stub({ novaSenha: 'abcdefgh' })),
    '/autenticacao/redefinir-senha',
    { novaSenha: 'abcdefgh' },
  ],
];

describe('authService requests', () => {
  afterEach(restoreApi);

  it.each(cases)('%s posts to its endpoint', async (_name, call, url, body) => {
    const adapter = mockApi();

    await call();

    expect(describeRequest(lastRequest(adapter))).toEqual({
      method: 'post',
      url,
      body,
      params: undefined,
    });
  });

  it('sends the registration as multipart form data skipping missing fields', async () => {
    const adapter = mockApi();
    const photo = new Blob(['png'], { type: 'image/png' });

    await authService.register(
      stub({ nome: 'Ana', matricula: 20240001, observacao: undefined, foto: photo }),
    );

    const request = lastRequest(adapter);
    const form = request.data as FormData;
    expect([request.url, [...form.keys()]]).toEqual([
      '/autenticacao/registro',
      ['nome', 'matricula', 'foto'],
    ]);
  });

  it('sends registration values as text and the photo as a file', async () => {
    const adapter = mockApi();

    await authService.register(
      stub({ nome: 'Ana', matricula: 20240001, foto: new Blob(['png'], { type: 'image/png' }) }),
    );

    const form = lastRequest(adapter).data as FormData;
    expect([form.get('matricula'), form.get('foto')]).toEqual(['20240001', expect.any(Blob)]);
  });

  it('returns the session sent by the API on login', async () => {
    mockApi({ token: 'jwt' });

    await expect(authService.login(stub({}))).resolves.toEqual({ token: 'jwt' });
  });
});
