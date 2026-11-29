import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { skipIfBackendUnavailable } from './helpers/fullstack';

const API = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const PASSWORD = 'senha-secreta';
const TUTOR_EMAIL = 'carlos@uefs.br';
const ANA_EMAIL = '20240001@discente.uefs.br';
const JOAO_EMAIL = '20240002@discente.uefs.br';
const FIRST_JUSTIFICATION = 'Participação revisada após conversa com a aluna.';
const LATEST_JUSTIFICATION = 'Nota corrigida após revisão final da mesa tutorial.';

type Account = { token: string; id: string; nome: string };
type Scenario = {
  roomId: string;
  problemId: string;
  sessionId: string;
  criteria: string[];
  tutor: Account;
  ana: Account;
};

async function send<T>(
  request: APIRequestContext,
  token: string | null,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  data?: unknown,
): Promise<T> {
  const response = await request.fetch(`${API}${path}`, {
    method,
    data,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBeTruthy();
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function signIn(request: APIRequestContext, email: string): Promise<Account> {
  const { token, usuario } = await send<{ token: string; usuario: { id: string; nome: string } }>(
    request,
    null,
    'POST',
    '/autenticacao/login',
    { email, senha: PASSWORD },
  );
  const terms = await send<{ aceito: boolean; versaoVigente: string }>(
    request,
    token,
    'GET',
    '/usuarios/meu-aceite-termo',
  );
  if (!terms.aceito) {
    await send(request, token, 'POST', '/usuarios/meu-aceite-termo', {
      versao: terms.versaoVigente,
    });
  }
  return { token, id: usuario.id, nome: usuario.nome };
}

function today() {
  const date = new Date();
  return [date.getDate(), date.getMonth() + 1, date.getFullYear()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

async function evaluate(
  request: APIRequestContext,
  scenario: Scenario,
  student: Account,
  grade: number,
  justification?: string,
) {
  await send(
    request,
    scenario.tutor.token,
    'PUT',
    `/sessoes/${scenario.sessionId}/avaliacoes/${student.id}`,
    {
      itens: scenario.criteria.map((criterioId) => ({ criterioId, nota: grade })),
      notaCargo: null,
      enviar: true,
      ...(justification ? { justificativa: justification } : {}),
    },
  );
}

async function createScenario(request: APIRequestContext): Promise<Scenario> {
  const tutor = await signIn(request, TUTOR_EMAIL);
  const students = [await signIn(request, ANA_EMAIL), await signIn(request, JOAO_EMAIL)];
  const room = await send<{ id: string; codigoSala: string }>(
    request,
    tutor.token,
    'POST',
    '/salas',
    {
      nome: `E2E justificativa de nota ${Date.now()}`,
      codigoDisciplina: 'EXA584',
      semestre: '2026.2',
    },
  );
  for (const student of students) {
    await send(request, student.token, 'POST', '/salas/ingressar/codigo', {
      codigoSala: room.codigoSala,
    });
  }
  const problem = await send<{ id: string }>(
    request,
    tutor.token,
    'POST',
    `/salas/${room.id}/problemas`,
    { titulo: 'Problema com nota alterada' },
  );
  const session = await send<{ id: string }>(
    request,
    tutor.token,
    'POST',
    `/salas/${room.id}/problemas/${problem.id}/sessoes`,
    { titulo: 'Sessão com nota alterada', descricao: null, data: today() },
  );
  await send(request, tutor.token, 'PUT', `/sessoes/${session.id}/chamada`, {
    registros: students.map((student, index) => ({
      alunoId: student.id,
      status: 'PRESENTE',
      lugar: index + 1,
    })),
  });
  const evaluation = await send<{ criterios: Array<{ id: string }> }>(
    request,
    tutor.token,
    'GET',
    `/sessoes/${session.id}/avaliacoes/${students[0]!.id}`,
  );
  const scenario: Scenario = {
    roomId: room.id,
    problemId: problem.id,
    sessionId: session.id,
    criteria: evaluation.criterios.map((criterion) => criterion.id),
    tutor,
    ana: students[0]!,
  };
  for (const student of students) {
    await evaluate(request, scenario, student, 6);
    await send(
      request,
      tutor.token,
      'PUT',
      `/sessoes/${session.id}/alunos/${student.id}/feedback`,
      {
        texto: `Feedback da sessão para ${student.nome}.`,
      },
    );
  }
  return scenario;
}

async function loginAs(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('Email Institucional').fill(email);
  await page.getByPlaceholder('Informe sua senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/turmas/, { timeout: 10_000 });
}

function gradeChangeNotice(scope: Page | Locator) {
  return scope.getByRole('region', { name: 'Alteração da nota' });
}

test.describe.serial('E2E Full-Stack: justificativa da alteração da nota da sessão', () => {
  let scenario: Scenario;
  const sessionFeedbackPath = () =>
    `/turmas/${scenario.roomId}/problemas/${scenario.problemId}/sessoes/${scenario.sessionId}/feedback`;
  const problemFeedbacksPath = () =>
    `/turmas/${scenario.roomId}/problemas/${scenario.problemId}/feedbacks`;

  test.beforeAll(async ({ request }) => {
    await skipIfBackendUnavailable();
    scenario = await createScenario(request);
  });

  test.afterAll(async ({ request }) => {
    if (!scenario) return;
    const tutor = await signIn(request, TUTOR_EMAIL);
    await send(request, tutor.token, 'DELETE', `/salas/${scenario.roomId}`);
  });

  test('não mostra aviso enquanto a nota da sessão não foi alterada', async ({ page }) => {
    await loginAs(page, ANA_EMAIL);
    await page.goto(sessionFeedbackPath());

    await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 6,0');
    await expect(gradeChangeNotice(page)).toHaveCount(0);
  });

  test('mostra à aluna a justificativa e a data da alteração da nota', async ({
    page,
    request,
  }) => {
    await evaluate(request, scenario, scenario.ana, 8, FIRST_JUSTIFICATION);
    await loginAs(page, ANA_EMAIL);
    await page.goto(sessionFeedbackPath());

    await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 8,0');
    const notice = gradeChangeNotice(page);
    await expect(notice).toContainText(/Nota alterada pelo professor em \d{2}\/\d{2}\/\d{4}/);
    await expect(notice).toContainText(`Justificativa: ${FIRST_JUSTIFICATION}`);
  });

  test('exibe somente a alteração mais recente após recarregar a página', async ({
    page,
    request,
  }) => {
    await loginAs(page, ANA_EMAIL);
    await page.goto(sessionFeedbackPath());
    await expect(gradeChangeNotice(page)).toContainText(FIRST_JUSTIFICATION);

    await evaluate(request, scenario, scenario.ana, 9, LATEST_JUSTIFICATION);
    await page.reload();

    await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 9,0');
    await expect(gradeChangeNotice(page)).toHaveCount(1);
    await expect(gradeChangeNotice(page)).toContainText(LATEST_JUSTIFICATION);
    await expect(page.getByText(FIRST_JUSTIFICATION)).toHaveCount(0);

    await page.goto(problemFeedbacksPath());
    const sessions = page.getByRole('region', { name: 'Feedbacks por Sessão' });
    await expect(gradeChangeNotice(sessions)).toContainText(LATEST_JUSTIFICATION);
  });

  test('não exibe a justificativa da colega para outro aluno', async ({ page }) => {
    await loginAs(page, JOAO_EMAIL);
    await page.goto(sessionFeedbackPath());

    await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 6,0');
    await expect(gradeChangeNotice(page)).toHaveCount(0);
    await expect(page.getByText(LATEST_JUSTIFICATION)).toHaveCount(0);
  });
});
