import { expect, type Browser, type Page } from '@playwright/test';
import {
  acceptCurrentTermsFor,
  createRoomViaApi,
  joinRoomByCodeAs,
  SEED_PASSWORD,
  storedSessionToken,
} from './api';

export const APP_BASE_URL = 'http://localhost:5173';

export const SEED_TEACHER = { email: 'carlos@uefs.br', password: SEED_PASSWORD };

export const SEEDED_STUDENTS = [
  { email: '20240001@discente.uefs.br', password: SEED_PASSWORD, name: 'Ana Souza' },
  { email: '20240002@discente.uefs.br', password: SEED_PASSWORD, name: 'João Silva' },
  { email: '20240003@discente.uefs.br', password: SEED_PASSWORD, name: 'Beatriz Oliveira' },
] as const;

export async function openSharedPage(browser: Browser) {
  const context = await browser.newContext({ baseURL: APP_BASE_URL });
  return await context.newPage();
}

export async function closeSharedPage(page: Page) {
  await page.context().close();
}

export function shortRunId(length = 4) {
  return Date.now().toString().slice(-length);
}

export async function fillLoginForm(page: Page, email: string, password = SEED_PASSWORD) {
  await page.goto('/entrar');
  await page.getByLabel('Email Institucional').fill(email);
  await page.getByPlaceholder('Informe sua senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function loginThroughUi(page: Page, email: string, password = SEED_PASSWORD) {
  await fillLoginForm(page, email, password);
  await expect(page).toHaveURL(/\/turmas/, { timeout: 10000 });
}

export async function setupIsolatedRoomWithStudents(
  page: Page,
  room: { nome: string; codigoDisciplina: string; semestre: string },
  students: ReadonlyArray<{ email: string; password: string }> = SEEDED_STUDENTS,
) {
  const token = await storedSessionToken(page);
  await acceptCurrentTermsFor(page.request, token);
  const created = await createRoomViaApi(page.request, token, room);
  for (const student of students) {
    await joinRoomByCodeAs(page.request, student, created.codigoSala);
  }
  return created;
}

export async function openRoomBySearch(page: Page, roomName: string) {
  await page.getByPlaceholder('Pesquisar turma').fill(roomName);
  await page.getByRole('heading', { level: 3, name: roomName }).click();
}

export async function createProblemQuickly(page: Page, problemTitle: string) {
  await page.getByRole('button', { name: 'Ações de problema' }).click();
  await page.getByRole('button', { name: 'Criar novo problema' }).click();
  await page.getByLabel('Título do Problema').fill(problemTitle);
  await page.getByRole('dialog').getByRole('button', { name: 'Criar Problema' }).click();
  await page.getByRole('heading', { level: 3, name: problemTitle }).click();
}

export async function createSessionQuickly(
  page: Page,
  session: { title: string; description: string; date: string },
) {
  await page.getByRole('button', { name: 'Ações da sessão' }).click();
  await page.getByRole('button', { name: 'Criar nova sessão' }).click();
  await page.getByLabel('Título da Sessão').fill(session.title);
  await page.getByLabel('Descrição da Sessão').fill(session.description);
  await page.getByLabel('Data da Sessão').fill(session.date);
  await page.getByRole('dialog').getByRole('button', { name: 'Criar sessão' }).click();
  await page.getByRole('heading', { level: 3, name: new RegExp(session.title) }).click();
}
