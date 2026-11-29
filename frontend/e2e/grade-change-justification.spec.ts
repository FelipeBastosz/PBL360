import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { skipIfBackendUnavailable } from './helpers/fullstack';

const API = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const PASSWORD = 'senha-secreta';
const TUTOR_EMAIL = 'carlos@uefs.br';
const STUDENT_EMAILS = [1, 2, 3, 4].map((n) => `2024000${n}@discente.uefs.br`);
const [ANA_EMAIL, JOAO_EMAIL] = STUDENT_EMAILS as [string, string];

type LoginResponse = { token: string; expiraEm: string; usuario: { id: string; nome: string } };
type Account = { token: string; id: string; nome: string; session: LoginResponse };
type Scenario = {
  roomId: string;
  problemId: string;
  sessionId: string;
  tutor: Account;
  students: Account[];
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

// One API login per account: the auth endpoint is rate limited per identity.
const accounts = new Map<string, Promise<Account>>();

function signIn(request: APIRequestContext, email: string): Promise<Account> {
  if (!accounts.has(email)) accounts.set(email, authenticate(request, email));
  return accounts.get(email)!;
}

async function authenticate(request: APIRequestContext, email: string): Promise<Account> {
  const session = await send<LoginResponse>(request, null, 'POST', '/autenticacao/login', {
    email,
    senha: PASSWORD,
  });
  const { token, usuario } = session;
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
  return { token, id: usuario.id, nome: usuario.nome, session };
}

function today() {
  const date = new Date();
  return [date.getDate(), date.getMonth() + 1, date.getFullYear()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

type Room = { id: string; tutor: Account; students: Account[] };

// One room per run: joining a room is rate limited per student.
let room: Promise<Room> | undefined;

function sharedRoom(request: APIRequestContext): Promise<Room> {
  room ??= createRoom(request);
  return room;
}

async function createRoom(request: APIRequestContext): Promise<Room> {
  const tutor = await signIn(request, TUTOR_EMAIL);
  const students: Account[] = [];
  for (const email of STUDENT_EMAILS) students.push(await signIn(request, email));
  const created = await send<{ id: string; codigoSala: string }>(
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
      codigoSala: created.codigoSala,
    });
  }
  return { id: created.id, tutor, students };
}

// Own problem and session per scenario, held today with every student present.
async function createScenario(request: APIRequestContext, label: string): Promise<Scenario> {
  const { id: roomId, tutor, students } = await sharedRoom(request);
  const problem = await send<{ id: string }>(
    request,
    tutor.token,
    'POST',
    `/salas/${roomId}/problemas`,
    { titulo: `Problema ${label}` },
  );
  const session = await send<{ id: string }>(
    request,
    tutor.token,
    'POST',
    `/salas/${roomId}/problemas/${problem.id}/sessoes`,
    { titulo: `Sessão ${label}`, descricao: null, data: today() },
  );
  await send(request, tutor.token, 'PUT', `/sessoes/${session.id}/chamada`, {
    registros: students.map((student, index) => ({
      alunoId: student.id,
      status: 'PRESENTE',
      lugar: index + 1,
    })),
  });
  return { roomId, problemId: problem.id, sessionId: session.id, tutor, students };
}

async function criteriaOf(request: APIRequestContext, token: string, path: string) {
  const form = await send<{ criterios: Array<{ id: string }> }>(request, token, 'GET', path);
  return form.criterios.map((criterion) => criterion.id);
}

async function evaluateAsTutor(
  request: APIRequestContext,
  scenario: Scenario,
  student: Account,
  grade: number,
  justification?: string,
) {
  const path = `/sessoes/${scenario.sessionId}/avaliacoes/${student.id}`;
  const criteria = await criteriaOf(request, scenario.tutor.token, path);
  await send(request, scenario.tutor.token, 'PUT', path, {
    itens: criteria.map((criterioId) => ({ criterioId, nota: grade })),
    notaCargo: null,
    enviar: true,
    ...(justification ? { justificativa: justification } : {}),
  });
}

async function releaseStudentEvaluations(
  request: APIRequestContext,
  scenario: Scenario,
  type: 'autoavaliacao' | 'pares',
) {
  await send(request, scenario.tutor.token, 'PUT', `/sessoes/${scenario.sessionId}/liberacoes`, {
    [type]: { liberada: true, prazo: null },
  });
}

async function adjustStudentGrade(
  request: APIRequestContext,
  scenario: Scenario,
  student: Account,
  tipo: 'AUTOAVALIACAO' | 'PARES',
  novaNota: number,
  justificativa: string,
) {
  await send(
    request,
    scenario.tutor.token,
    'POST',
    `/sessoes/${scenario.sessionId}/autoavaliacoes/${student.id}/ajustes`,
    { novaNota, justificativa, tipo },
  );
}

async function decidePokerRoundWithTutorGrade(
  request: APIRequestContext,
  scenario: Scenario,
  target: Account,
  justificativa: string,
) {
  const { tutor, sessionId, students } = scenario;
  await send(request, tutor.token, 'POST', `/sessoes/${sessionId}/poker`, {
    anonimo: false,
    ordem: 'MANUAL',
  });
  const base = `/sessoes/${sessionId}/poker/rodadas`;
  const round = await send<{ rodadaId: string }>(request, tutor.token, 'POST', base, {
    alunoId: target.id,
  });
  for (const voter of students.filter((student) => student.id !== target.id)) {
    await send(request, voter.token, 'PUT', `${base}/${round.rodadaId}/voto`, { nota: 7 });
  }
  await send(request, tutor.token, 'POST', `${base}/${round.rodadaId}/revelar`);
  await send(request, tutor.token, 'POST', `${base}/${round.rodadaId}/decisao`, {
    acao: 'REAJUSTAR',
    nota: 9,
    justificativa,
  });
}

// Opens the app with the real session the backend issued, as the login screen would store it.
async function signInBrowser(page: Page, request: APIRequestContext, email: string) {
  const { session } = await signIn(request, email);
  await page.goto('/entrar');
  await page.evaluate(
    (value) => localStorage.setItem('pbl360.session', value),
    JSON.stringify(session),
  );
}

function gradeChangeNotice(scope: Page | Locator) {
  return scope.getByRole('region', { name: 'Alteração da nota' });
}

function sessionFeedbackPath(scenario: Scenario) {
  return `/turmas/${scenario.roomId}/problemas/${scenario.problemId}/sessoes/${scenario.sessionId}/feedback`;
}

function problemFeedbacksPath(scenario: Scenario) {
  return `/turmas/${scenario.roomId}/problemas/${scenario.problemId}/feedbacks`;
}

async function expectStudentSeesJustification(page: Page, scenario: Scenario, text: string) {
  await page.goto(sessionFeedbackPath(scenario));
  const notice = gradeChangeNotice(page);
  await expect(notice).toHaveCount(1);
  await expect(notice).toContainText(/Nota alterada pelo professor em \d{2}\/\d{2}\/\d{4}/);
  await expect(notice).toContainText(`Justificativa: ${text}`);
}

test.describe.serial('E2E Full-Stack: justificativa da alteração da nota para o aluno', () => {
  test.afterAll(async ({ request }) => {
    if (!room) return;
    const { id, tutor } = await room;
    await send(request, tutor.token, 'DELETE', `/salas/${id}`);
  });

  test.describe('ajuste dos critérios da avaliação do tutor', () => {
    const FIRST = 'Participação revisada após conversa com a aluna.';
    const LATEST = 'Nota corrigida após revisão final da mesa tutorial.';
    let scenario: Scenario;

    test.beforeAll(async ({ request }) => {
      await skipIfBackendUnavailable();
      scenario = await createScenario(request, 'critérios');
      for (const student of scenario.students.slice(0, 2)) {
        await evaluateAsTutor(request, scenario, student, 6);
        await send(
          request,
          scenario.tutor.token,
          'PUT',
          `/sessoes/${scenario.sessionId}/alunos/${student.id}/feedback`,
          { texto: `Feedback da sessão para ${student.nome}.` },
        );
      }
    });

    test('não mostra aviso enquanto a nota da sessão não foi alterada', async ({
      page,
      request,
    }) => {
      await signInBrowser(page, request, ANA_EMAIL);
      await page.goto(sessionFeedbackPath(scenario));

      await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 6,0');
      await expect(gradeChangeNotice(page)).toHaveCount(0);
    });

    test('mostra à aluna a justificativa e a data da alteração da nota', async ({
      page,
      request,
    }) => {
      await evaluateAsTutor(request, scenario, scenario.students[0]!, 8, FIRST);
      await signInBrowser(page, request, ANA_EMAIL);

      await expectStudentSeesJustification(page, scenario, FIRST);
      await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 8,0');
    });

    test('exibe somente a alteração mais recente após recarregar a página', async ({
      page,
      request,
    }) => {
      await signInBrowser(page, request, ANA_EMAIL);
      await page.goto(sessionFeedbackPath(scenario));
      await expect(gradeChangeNotice(page)).toContainText(FIRST);

      await evaluateAsTutor(request, scenario, scenario.students[0]!, 9, LATEST);
      await page.reload();

      await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 9,0');
      await expect(gradeChangeNotice(page)).toHaveCount(1);
      await expect(gradeChangeNotice(page)).toContainText(LATEST);
      await expect(page.getByText(FIRST)).toHaveCount(0);

      await page.goto(problemFeedbacksPath(scenario));
      const sessions = page.getByRole('region', { name: 'Feedbacks por Sessão' });
      await expect(gradeChangeNotice(sessions)).toContainText(LATEST);
    });

    test('não exibe a justificativa da colega para outro aluno', async ({ page, request }) => {
      await signInBrowser(page, request, JOAO_EMAIL);
      await page.goto(sessionFeedbackPath(scenario));

      await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 6,0');
      await expect(gradeChangeNotice(page)).toHaveCount(0);
      await expect(page.getByText(LATEST)).toHaveCount(0);
    });
  });

  test.describe('ajuste da nota do Planning Poker', () => {
    const DECISION = 'Reajuste da média após a discussão da rodada.';
    const HISTORY = 'Nota do poker revista no histórico de avaliações.';
    let scenario: Scenario;

    test.beforeAll(async ({ request }) => {
      await skipIfBackendUnavailable();
      scenario = await createScenario(request, 'planning poker');
      await decidePokerRoundWithTutorGrade(request, scenario, scenario.students[0]!, DECISION);
    });

    test('mostra a justificativa da decisão da rodada com nota reajustada', async ({
      page,
      request,
    }) => {
      await signInBrowser(page, request, ANA_EMAIL);

      await expectStudentSeesJustification(page, scenario, DECISION);
    });

    test('mostra o ajuste feito pelo professor no histórico de avaliações', async ({
      page,
      request,
    }) => {
      const ana = scenario.students[0]!;
      await signInBrowser(page, request, TUTOR_EMAIL);
      await page.goto(
        `/turmas/${scenario.roomId}/problemas/${scenario.problemId}/sessoes/${scenario.sessionId}/historico`,
      );
      await page.getByRole('button', { name: `Ajustar nota de ${ana.nome}` }).click();
      const dialog = page.getByRole('dialog', { name: ana.nome });
      await dialog.getByLabel('Nova nota').fill('9.5');
      await dialog.getByLabel('Justificativa do ajuste').fill(HISTORY);
      await dialog.getByRole('button', { name: 'Salvar ajuste' }).click();
      await expect(page.getByText('Ajuste de nota salvo com sucesso!')).toBeVisible();

      await signInBrowser(page, request, ANA_EMAIL);
      await expectStudentSeesJustification(page, scenario, HISTORY);
      await expect(page.getByText(DECISION)).toHaveCount(0);
    });
  });

  test.describe('ajuste da autoavaliação', () => {
    const JUSTIFICATION = 'Autoavaliação ajustada após conferência dos critérios.';
    let scenario: Scenario;

    test.beforeAll(async ({ request }) => {
      await skipIfBackendUnavailable();
      scenario = await createScenario(request, 'autoavaliação');
      await releaseStudentEvaluations(request, scenario, 'autoavaliacao');
      const ana = scenario.students[0]!;
      const path = `/sessoes/${scenario.sessionId}/autoavaliacao`;
      const criteria = await criteriaOf(request, ana.token, path);
      await send(request, ana.token, 'PUT', path, {
        itens: criteria.map((criterioId) => ({ criterioId, nota: 10 })),
        enviar: true,
      });
      await adjustStudentGrade(request, scenario, ana, 'AUTOAVALIACAO', 8, JUSTIFICATION);
    });

    test('mostra à aluna a justificativa do ajuste da autoavaliação', async ({ page, request }) => {
      await signInBrowser(page, request, ANA_EMAIL);

      await expectStudentSeesJustification(page, scenario, JUSTIFICATION);
    });
  });

  test.describe('ajuste da avaliação entre pares', () => {
    const JUSTIFICATION = 'Nota de pares ajustada após revisão do professor.';
    let scenario: Scenario;

    test.beforeAll(async ({ request }) => {
      await skipIfBackendUnavailable();
      scenario = await createScenario(request, 'pares');
      await releaseStudentEvaluations(request, scenario, 'pares');
      const [ana, joao] = scenario.students as [Account, Account];
      const path = `/sessoes/${scenario.sessionId}/pares/${ana.id}`;
      const criteria = await criteriaOf(request, joao.token, path);
      await send(request, joao.token, 'PUT', path, {
        itens: criteria.map((criterioId) => ({ criterioId, nota: 6 })),
        enviar: true,
      });
      await adjustStudentGrade(request, scenario, ana, 'PARES', 8, JUSTIFICATION);
    });

    test('mostra à aluna a justificativa do ajuste da nota de pares', async ({ page, request }) => {
      await signInBrowser(page, request, ANA_EMAIL);

      await expectStudentSeesJustification(page, scenario, JUSTIFICATION);
    });
  });
});
