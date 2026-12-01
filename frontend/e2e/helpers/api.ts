import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';

export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const DEFAULT_PASSWORD = 'senha-secreta';
const CACHE_DIR = join(tmpdir(), 'pbl360-e2e-sessions');
const MIN_VALIDITY_MS = 5 * 60 * 1000;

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

function hashKey(email: string, password: string): string {
  return createHash('sha256').update(`${API_URL}|${email}|${password}`).digest('hex');
}

function cachePathFor(keyHash: string): string {
  return join(CACHE_DIR, `${keyHash}.json`);
}

function isNotExpiringSoon(session: AuthSession): boolean {
  return new Date(session.expiraEm).getTime() - Date.now() >= MIN_VALIDITY_MS;
}

function readDiskSession(keyHash: string): AuthSession | null {
  try {
    const file = cachePathFor(keyHash);
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, 'utf8')) as AuthSession;
  } catch {
    return null;
  }
}

function writeDiskSession(keyHash: string, session: AuthSession) {
  try {
    mkdirSync(CACHE_DIR, { recursive: true });
    const target = cachePathFor(keyHash);
    const tmp = `${target}.tmp.${process.pid}.${Date.now()}`;
    writeFileSync(tmp, JSON.stringify(session), 'utf8');
    renameSync(tmp, target);
  } catch {
    // ignore cache write issues
  }
}

export function invalidateSessionCache(email: string, password = DEFAULT_PASSWORD) {
  const keyHash = hashKey(email, password);
  sessionCache.delete(keyHash);
  try {
    rmSync(cachePathFor(keyHash), { force: true });
  } catch {
    // ignore cache cleanup issues
  }
}

async function isSessionValid(session: AuthSession): Promise<boolean> {
  if (!isNotExpiringSoon(session)) return false;
  try {
    const res = await fetch(`${API_URL}/usuarios/meu-aceite-termo`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

function parseRetryAfterMs(res: Response, fallbackMs: number): number {
  const header = res.headers.get('retry-after');
  if (!header) return fallbackMs;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const dateMs = Date.parse(header) - Date.now();
  return Number.isFinite(dateMs) && dateMs > 0 ? dateMs : fallbackMs;
}

export async function skipIfBackendUnavailable() {
  try {
    const response = await fetch(`${API_URL}/health`);
    if (!response.ok && response.status !== 401 && response.status !== 404) {
      test.skip(true, `Backend não respondeu com sucesso em ${API_URL}`);
    }
  } catch {
    test.skip(
      true,
      `Backend NestJS não está rodando em ${API_URL}. Inicie com "npm run dev:backend".`,
    );
  }
}

async function acceptCurrentTermsIfNeeded(token: string) {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const statusRes = await fetch(`${API_URL}/usuarios/meu-aceite-termo`, { headers });
  if (!statusRes.ok) return;
  const status = (await statusRes.json()) as { aceito: boolean; versaoVigente: string };
  if (status.aceito) return;
  await fetch(`${API_URL}/usuarios/meu-aceite-termo`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ versao: status.versaoVigente }),
  });
}

export async function signInViaApi(
  email: string,
  password = DEFAULT_PASSWORD,
  options: { forceFresh?: boolean; autoAcceptTerms?: boolean } = {},
): Promise<AuthSession> {
  const { forceFresh = false, autoAcceptTerms = true } = options;
  const keyHash = hashKey(email, password);

  if (!forceFresh) {
    const inMemory = sessionCache.get(keyHash);
    if (inMemory && isNotExpiringSoon(inMemory)) return inMemory;

    const fromDisk = readDiskSession(keyHash);
    if (fromDisk && (await isSessionValid(fromDisk))) {
      sessionCache.set(keyHash, fromDisk);
      return fromDisk;
    }
  }

  let res: Response | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    res = await fetch(`${API_URL}/autenticacao/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha: password }),
    });
    if (res.status !== 429) break;
    const waitMs = parseRetryAfterMs(res, 10_000);
    if (waitMs > 15_000) break;
    await new Promise((resolve) => setTimeout(resolve, waitMs + 250));
  }
  if (!res || !res.ok) {
    throw new Error(`Falha ao autenticar ${email}: HTTP ${res?.status ?? 'unknown'}`);
  }
  const session = (await res.json()) as AuthSession;
  if (autoAcceptTerms) await acceptCurrentTermsIfNeeded(session.token);

  sessionCache.set(keyHash, session);
  writeDiskSession(keyHash, session);
  return session;
}

let seedCounter = 0;

export async function applySession(page: Page, session: AuthSession) {
  const markerKey = `__pbl360_e2e_seed_${++seedCounter}`;
  await page.addInitScript(
    ({ storedSession, key }: { storedSession: AuthSession; key: string }) => {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
      localStorage.setItem('pbl360.session', JSON.stringify(storedSession));
    },
    { storedSession: session, key: markerKey },
  );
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

  let res: Response | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(`${API_URL}${path}`, { ...init, headers });
    if (res.status !== 429) break;
    const waitMs = parseRetryAfterMs(res, 15_000);
    if (waitMs > 65_000) break;
    await new Promise((resolve) => setTimeout(resolve, waitMs + 250));
  }
  if (!res || !res.ok) {
    throw new Error(
      `${init.method ?? 'GET'} ${path} falhou: HTTP ${res?.status ?? 'unknown'} ${res ? await res.text() : ''}`,
    );
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
