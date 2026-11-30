import { test, type Page } from '@playwright/test';

export const API_URL = 'http://localhost:3000/api';
const DEFAULT_PASSWORD = 'senha-secreta';

export interface AuthSession {
  token: string;
  expiraEm: string;
  usuario: {
    id: string;
    nome: string;
    email: string;
    tipo: 'PROFESSOR' | 'ALUNO';
    matricula?: string | null;
    possuiFoto?: boolean;
    ativo: boolean;
  };
}

const sessionCache = new Map<string, AuthSession>();

export async function skipIfBackendUnavailable() {
  try {
    const response = await fetch(`${API_URL}/health`);
    if (!response.ok && response.status !== 401 && response.status !== 404) {
      test.skip(true, 'Backend não respondeu com sucesso em http://localhost:3000');
    }
  } catch {
    test.skip(
      true,
      'Backend NestJS não está rodando em http://localhost:3000. Inicie com "npm run dev:backend".',
    );
  }
}

export async function signInViaApi(
  email: string,
  password = DEFAULT_PASSWORD,
  options: { forceFresh?: boolean } = {},
): Promise<AuthSession> {
  const cacheKey = `${email}:${password}`;
  if (!options.forceFresh) {
    const cached = sessionCache.get(cacheKey);
    if (cached) return cached;
  }

  let res: Response | undefined;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await fetch(`${API_URL}/autenticacao/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha: password }),
    });
    if (res.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 16_000));
  }
  if (!res || !res.ok) {
    throw new Error(`Falha ao autenticar ${email}: HTTP ${res?.status ?? 'unknown'}`);
  }
  const session = (await res.json()) as AuthSession;

  const headers = {
    Authorization: `Bearer ${session.token}`,
    'Content-Type': 'application/json',
  };
  const statusRes = await fetch(`${API_URL}/usuarios/meu-aceite-termo`, { headers });
  if (statusRes.ok) {
    const status = (await statusRes.json()) as { aceito: boolean; versaoVigente: string };
    if (!status.aceito) {
      await fetch(`${API_URL}/usuarios/meu-aceite-termo`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ versao: status.versaoVigente }),
      });
    }
  }
  sessionCache.set(cacheKey, session);
  return session;
}

export async function applySession(page: Page, session: AuthSession) {
  await page.addInitScript((storedSession: AuthSession) => {
    localStorage.setItem('pbl360.session', JSON.stringify(storedSession));
  }, session);
}

export async function apiRequest<T = unknown>(
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!res.ok) {
    throw new Error(
      `${init.method ?? 'GET'} ${path} falhou: HTTP ${res.status} ${await res.text()}`,
    );
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
