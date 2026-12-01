import type { APIRequestContext, Page } from '@playwright/test';

export const BACKEND_HEALTH_URL = 'http://localhost:3000/api/health';

export const SEED_PASSWORD = 'senha-secreta';

export async function requireBackend() {
  await fetch(BACKEND_HEALTH_URL);
}

export async function storedSessionToken(page: Page): Promise<string> {
  return await page.evaluate(
    () => (JSON.parse(localStorage.getItem('pbl360.session') ?? '{}') as { token: string }).token,
  );
}

export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export async function apiGet<T>(request: APIRequestContext, token: string, path: string) {
  const response = await request.get(path, { headers: bearer(token), failOnStatusCode: true });
  return (await response.json()) as T;
}

export async function apiSend<T>(
  request: APIRequestContext,
  token: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  data?: unknown,
) {
  const response = await request.fetch(path, {
    method,
    headers: bearer(token),
    data,
    failOnStatusCode: true,
  });
  const body = await response.text();
  return (body ? JSON.parse(body) : undefined) as T;
}

export async function acceptCurrentTermsFor(request: APIRequestContext, token: string) {
  const status = await apiGet<{ versaoVigente: string }>(
    request,
    token,
    '/api/usuarios/meu-aceite-termo',
  );
  return await apiSend<{ aceito: boolean }>(
    request,
    token,
    'POST',
    '/api/usuarios/meu-aceite-termo',
    {
      versao: status.versaoVigente,
    },
  );
}

export async function apiLogin(
  request: APIRequestContext,
  email: string,
  password = SEED_PASSWORD,
) {
  const response = await request.post('/api/autenticacao/login', {
    data: { email, senha: password },
    failOnStatusCode: true,
  });
  return ((await response.json()) as { token: string }).token;
}

export async function createRoomViaApi(
  request: APIRequestContext,
  token: string,
  room: { nome: string; codigoDisciplina: string; semestre: string },
) {
  return await apiSend<{ id: string; nome: string; codigoSala: string }>(
    request,
    token,
    'POST',
    '/api/salas',
    room,
  );
}

export async function joinRoomByCodeAs(
  request: APIRequestContext,
  student: { email: string; password?: string },
  roomCode: string,
) {
  const token = await apiLogin(request, student.email, student.password);
  await acceptCurrentTermsFor(request, token);
  await apiSend(request, token, 'POST', '/api/salas/ingressar/codigo', { codigoSala: roomCode });
  return token;
}
