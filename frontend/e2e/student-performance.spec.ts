import { expect, test, type Page, type Response } from '@playwright/test';
import { loginAsTeacher, openSeedRoom, skipIfBackendUnavailable } from './helpers/fullstack';

const STUDENT_NAME = 'Ana Souza';
const OTHER_STUDENT_NAME = 'João Silva';

type PerformanceSession = {
  sessaoId: string;
  problemaId: string;
  problemaTitulo: string;
  rotulo: string;
  data: string;
  nota: number | null;
};

type PerformanceBody = {
  aluno: { id: string; nome: string };
  sessoes: PerformanceSession[];
};

const isPerformanceResponse = (response: Response) =>
  response.request().method() === 'GET' &&
  /\/api\/salas\/[^/]+\/alunos\/[^/]+\/desempenho$/.test(new URL(response.url()).pathname);

// Same rounding the screen uses (utils/formatGrade): one decimal place and a comma.
const formatGrade = (nota: number) =>
  (Math.round((nota + Number.EPSILON) * 10) / 10).toFixed(1).replace('.', ',');

const formatDate = (data: string) => data.replaceAll('-', '/');

const pointLabel = (session: PerformanceSession) =>
  `${session.problemaTitulo}, ${session.rotulo}, ${formatDate(session.data)}: ${
    session.nota === null ? 'sem nota' : `nota ${formatGrade(session.nota)}`
  }`;

const focusCard = (page: Page) => page.getByRole('region', { name: 'Sessão selecionada' });

async function readPerformance(response: Promise<Response>): Promise<PerformanceBody> {
  const answer = await response;
  expect(answer.status()).toBe(200);
  return (await answer.json()) as PerformanceBody;
}

async function openStudentEvolution(page: Page) {
  await loginAsTeacher(page);
  await openSeedRoom(page);
  const roomId = new URL(page.url()).pathname.split('/')[2];
  await page.goto(`/turmas/${roomId}/participantes`);

  await page.getByRole('button', { name: `Ver detalhes de ${STUDENT_NAME}` }).click();
  const response = page.waitForResponse(isPerformanceResponse);
  await page
    .getByRole('dialog', { name: 'Detalhes do Aluno' })
    .getByRole('link', { name: 'Ver evolução nas sessões' })
    .click();

  const body = await readPerformance(response);
  expect(body.aluno.nome).toBe(STUDENT_NAME);
  expect(body.sessoes.length).toBeGreaterThan(0);
  return body;
}

test.describe('E2E Full-Stack: evolução do aluno para o professor', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('abre pela turma e mostra no gráfico e no card as notas devolvidas pela API', async ({
    page,
  }) => {
    const { sessoes } = await openStudentEvolution(page);
    const total = sessoes.length;
    const latest = sessoes[total - 1];

    await expect(page).toHaveURL(/\/turmas\/[^/]+\/participantes\/[^/]+\/evolucao$/);
    await expect(page.getByRole('heading', { name: 'Evolução do aluno' })).toBeVisible();
    await expect(focusCard(page).getByText(`Sessão ${total} de ${total}`)).toBeVisible();
    await expect(focusCard(page).getByText(latest.problemaTitulo)).toBeVisible();
    await expect(
      focusCard(page).getByText(latest.nota === null ? 'Sem nota' : formatGrade(latest.nota), {
        exact: true,
      }),
    ).toBeVisible();

    // Every session from the API is on the chart: a pending grade as "sem nota", never as zero.
    for (const session of sessoes) {
      await expect(page.getByRole('button', { name: pointLabel(session) }).first()).toBeAttached();
    }
  });

  test('navega entre as sessões pelos botões e pelo teclado', async ({ page }) => {
    const { sessoes } = await openStudentEvolution(page);
    const total = sessoes.length;
    test.skip(total < 2, 'O aluno do seed precisa de ao menos duas sessões.');

    await expect(page.getByRole('button', { name: 'Próxima sessão' })).toBeDisabled();
    await page.getByRole('button', { name: 'Sessão anterior' }).click();
    await expect(focusCard(page).getByText(`Sessão ${total - 1} de ${total}`)).toBeVisible();

    await page
      .getByRole('button', { name: pointLabel(sessoes[total - 2]) })
      .first()
      .focus();
    await page.keyboard.press('Home');
    await expect(focusCard(page).getByText(`Sessão 1 de ${total}`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sessão anterior' })).toBeDisabled();
  });

  test('filtra por problema no servidor e volta para todos os problemas', async ({ page }) => {
    const { sessoes } = await openStudentEvolution(page);
    const problem = sessoes[0];

    const filtered = page.waitForResponse(
      (response) =>
        isPerformanceResponse(response) &&
        new URL(response.url()).searchParams.get('problemaId') === problem.problemaId,
    );
    await page.getByRole('button', { name: problem.problemaTitulo, exact: true }).click();
    const body = await readPerformance(filtered);

    await expect(page).toHaveURL(new RegExp(`\\?problema=${problem.problemaId}$`));
    expect(body.sessoes.every((session) => session.problemaId === problem.problemaId)).toBe(true);
    await expect(
      focusCard(page).getByText(`Sessão ${body.sessoes.length} de ${body.sessoes.length}`),
    ).toBeVisible();

    const all = page.waitForResponse(
      (response) =>
        isPerformanceResponse(response) && !new URL(response.url()).searchParams.has('problemaId'),
    );
    await page.getByRole('button', { name: 'Todos', exact: true }).click();
    const everything = await readPerformance(all);
    await expect(
      focusCard(page).getByText(
        `Sessão ${everything.sessoes.length} de ${everything.sessoes.length}`,
      ),
    ).toBeVisible();
  });

  test('troca de aluno e mostra apenas os dados do novo aluno', async ({ page }) => {
    const previous = await openStudentEvolution(page);

    // Ignores late or repeated answers for the previous student (React runs effects twice in dev).
    const response = page.waitForResponse(
      (answer) =>
        isPerformanceResponse(answer) &&
        !new URL(answer.url()).pathname.includes(`/alunos/${previous.aluno.id}/`),
    );
    await page.getByLabel('Trocar aluno').selectOption({ label: OTHER_STUDENT_NAME });
    const body = await readPerformance(response);

    expect(body.aluno.nome).toBe(OTHER_STUDENT_NAME);
    await expect(page).toHaveURL(new RegExp(`/participantes/${body.aluno.id}/evolucao`));
    await expect(page.getByLabel('Trocar aluno')).toHaveValue(body.aluno.id);
    const total = body.sessoes.length;
    await expect(
      total > 0
        ? focusCard(page).getByText(`Sessão ${total} de ${total}`)
        : page.getByText('Nenhuma sessão registrada'),
    ).toBeVisible();
  });
});

test.describe('E2E Full-Stack: evolução do aluno no celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('rola só o gráfico, sem empurrar a página para o lado', async ({ page }) => {
    const { sessoes } = await openStudentEvolution(page);
    const total = sessoes.length;
    await expect(focusCard(page).getByText(`Sessão ${total} de ${total}`)).toBeVisible();

    if (total > 1) {
      await page.getByRole('button', { name: 'Sessão anterior' }).click();
      await expect(focusCard(page).getByText(`Sessão ${total - 1} de ${total}`)).toBeVisible();
    }

    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      scrollX: window.scrollX,
    }));
    expect(layout.overflow).toBeLessThanOrEqual(0);
    expect(layout.scrollX).toBe(0);
  });
});
