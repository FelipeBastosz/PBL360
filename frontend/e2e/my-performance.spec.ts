import { expect, test, type Page, type Response } from '@playwright/test';
import { loginAsStudent, openSeedRoom, skipIfBackendUnavailable } from './helpers/fullstack';

type ReceivedSession = {
  rotulo: string;
  data: string;
  nota?: number | null;
  feedback: { nota: number | null } | null;
};

type ReceivedProblem = { sessoes: ReceivedSession[] };

const isMyFeedbacksResponse = (response: Response) =>
  response.request().method() === 'GET' &&
  /\/api\/salas\/[^/]+\/problemas\/[^/]+\/meus-feedbacks$/.test(new URL(response.url()).pathname);

// Same rule as the screen: a session grade (self/peer) or the tutor grade sent with the feedback.
const releasedGrade = (session: ReceivedSession) =>
  session.nota !== undefined ? session.nota : (session.feedback?.nota ?? null);

const formatGrade = (nota: number) =>
  (Math.round((nota + Number.EPSILON) * 10) / 10).toFixed(1).replace('.', ',');

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const focusCard = (page: Page) => page.getByRole('region', { name: 'Sessão selecionada' });

async function openMyEvolution(page: Page) {
  await loginAsStudent(page);
  await openSeedRoom(page);
  // In development React runs effects twice, so each problem may be requested twice:
  // keep one answer per problem.
  const answers = new Map<string, Response>();
  page.on('response', (response) => {
    if (isMyFeedbacksResponse(response)) answers.set(new URL(response.url()).pathname, response);
  });

  await page.getByRole('link', { name: /Minha evolução/ }).click();

  await expect(page).toHaveURL(/\/turmas\/[^/]+\/minha-evolucao$/);
  await expect(
    focusCard(page).or(page.getByText('Nenhuma sessão registrada')).first(),
  ).toBeVisible();
  const unique = [...answers.values()];
  expect(unique.length).toBeGreaterThan(0);
  unique.forEach((answer) => expect(answer.status()).toBe(200));
  const problems = (await Promise.all(unique.map((answer) => answer.json()))) as ReceivedProblem[];
  return problems.flatMap((problem) => problem.sessoes);
}

test.describe('E2E Full-Stack: evolução do próprio aluno', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('abre pela página da turma e mostra só as notas já liberadas', async ({ page }) => {
    const sessions = await openMyEvolution(page);
    const total = sessions.length;
    test.skip(total === 0, 'O aluno do seed não tem sessões registradas.');

    await expect(page.getByRole('heading', { name: 'Minha evolução' })).toBeVisible();
    await expect(focusCard(page).getByText(`Sessão ${total} de ${total}`)).toBeVisible();

    // Every session is on the chart; without a released grade it shows as "sem nota", not zero.
    for (const session of sessions) {
      const grade = releasedGrade(session);
      const label = `, ${session.rotulo}, ${session.data.replaceAll('-', '/')}: ${
        grade === null ? 'sem nota' : `nota ${formatGrade(grade)}`
      }`;
      await expect(
        page.getByRole('button', { name: new RegExp(`${escape(label)}$`) }).first(),
      ).toBeAttached();
    }
  });

  test('não mostra as marcações de comportamento ao aluno', async ({ page }) => {
    const sessions = await openMyEvolution(page);
    test.skip(sessions.length === 0, 'O aluno do seed não tem sessões registradas.');

    for (let index = 0; index < Math.min(sessions.length, 5); index += 1) {
      await expect(page.getByText('Marcações')).toHaveCount(0);
      const previous = page.getByRole('button', { name: 'Sessão anterior' });
      if (await previous.isDisabled()) break;
      await previous.click();
    }
  });

  test('filtra por problema e volta para todos', async ({ page }) => {
    await openMyEvolution(page);
    const filter = page.getByRole('group', { name: 'Filtrar por problema' });
    const firstProblem = filter.getByRole('button').nth(1);
    const problemTitle = (await firstProblem.textContent())?.trim() ?? '';

    await firstProblem.click();

    await expect(page).toHaveURL(/\?problema=[^&]+$/);
    await expect(firstProblem).toHaveAttribute('aria-pressed', 'true');
    await expect(
      focusCard(page)
        .getByText(problemTitle)
        .or(page.getByText(`Você ainda não tem sessões registradas em ${problemTitle}.`))
        .first(),
    ).toBeVisible();

    await filter.getByRole('button', { name: 'Todos', exact: true }).click();
    await expect(page).toHaveURL(/\/minha-evolucao$/);
  });
});

test.describe('E2E Full-Stack: evolução do próprio aluno no celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('cabe na tela sem rolagem lateral', async ({ page }) => {
    await openMyEvolution(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
