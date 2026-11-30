import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { skipIfBackendUnavailable } from './helpers/fullstack';

const API = process.env.E2E_API_URL ?? 'http://localhost:3000/api';
const PASSWORD = 'senha-secreta';

type SessionPayload = {
  token: string;
  expiraEm: string;
  usuario: {
    id: string;
    nome: string;
    email: string;
    tipo: string;
    matricula?: string | null;
    ativo: boolean;
  };
};

type Account = { token: string; id: string; nome: string; session: SessionPayload };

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
  const session = await send<SessionPayload>(request, null, 'POST', '/autenticacao/login', {
    email,
    senha: PASSWORD,
  });
  const terms = await send<{ aceito: boolean; versaoVigente: string }>(
    request,
    session.token,
    'GET',
    '/usuarios/meu-aceite-termo',
  );
  if (!terms.aceito) {
    await send(request, session.token, 'POST', '/usuarios/meu-aceite-termo', {
      versao: terms.versaoVigente,
    });
  }
  return { token: session.token, id: session.usuario.id, nome: session.usuario.nome, session };
}

async function switchSession(page: Page, account: Account) {
  await page.goto('/entrar');
  await page.evaluate((session) => {
    localStorage.setItem('pbl360.session', JSON.stringify(session));
  }, account.session);
}

async function createObservationScenario(request: APIRequestContext) {
  const tutor = await signIn(request, 'carlos@uefs.br');
  const coTutor = await signIn(request, 'maria@uefs.br');
  const ana = await signIn(request, '20240001@discente.uefs.br');
  const joao = await signIn(request, '20240002@discente.uefs.br');

  const room = await send<{ id: string; codigoSala: string }>(
    request,
    tutor.token,
    'POST',
    '/salas',
    {
      nome: `E2E Obs Gaps ${Date.now()}`,
      codigoDisciplina: 'EXA801',
      semestre: '2026.2',
    },
  );
  await send(request, tutor.token, 'POST', `/salas/${room.id}/professores`, {
    professorId: coTutor.id,
  });
  for (const student of [ana, joao]) {
    await send(request, student.token, 'POST', '/salas/ingressar/codigo', {
      codigoSala: room.codigoSala,
    });
  }

  const problem = await send<{ id: string }>(
    request,
    tutor.token,
    'POST',
    `/salas/${room.id}/problemas`,
    { titulo: 'Problema Observações E2E' },
  );
  const session = await send<{ id: string }>(
    request,
    tutor.token,
    'POST',
    `/salas/${room.id}/problemas/${problem.id}/sessoes`,
    { titulo: 'Sessão Observações E2E', descricao: null, data: '10-12-2026' },
  );

  await send(request, tutor.token, 'PUT', `/sessoes/${session.id}/chamada`, {
    registros: [
      { alunoId: ana.id, status: 'PRESENTE', lugar: 1 },
      { alunoId: joao.id, status: 'PRESENTE', lugar: 2 },
    ],
  });

  const tags = await send<Array<{ id: string; nome: string }>>(
    request,
    tutor.token,
    'GET',
    '/marcacoes',
  );
  const atraso = tags.find((tag) => tag.nome === 'Atraso');
  expect(atraso).toBeDefined();

  for (let i = 0; i < 2; i += 1) {
    await send(
      request,
      tutor.token,
      'POST',
      `/sessoes/${session.id}/alunos/${ana.id}/observacoes`,
      { marcacaoIds: [atraso!.id] },
    );
  }

  await send(request, tutor.token, 'POST', `/sessoes/${session.id}/poker`, {
    anonimo: false,
    ordem: 'MANUAL',
  });
  const roundAna = await send<{ rodadaId: string }>(
    request,
    tutor.token,
    'POST',
    `/sessoes/${session.id}/poker/rodadas`,
    { alunoId: ana.id },
  );
  await send(
    request,
    joao.token,
    'PUT',
    `/sessoes/${session.id}/poker/rodadas/${roundAna.rodadaId}/voto`,
    { nota: 8 },
  );
  await send(
    request,
    tutor.token,
    'POST',
    `/sessoes/${session.id}/poker/rodadas/${roundAna.rodadaId}/revelar`,
  );
  await send(
    request,
    tutor.token,
    'POST',
    `/sessoes/${session.id}/poker/rodadas/${roundAna.rodadaId}/decisao`,
    { acao: 'ACEITAR' },
  );

  // Open a live round for João so Ana sees the student Planning Poker voting screen.
  await send(request, tutor.token, 'POST', `/sessoes/${session.id}/poker/rodadas`, {
    alunoId: joao.id,
  });

  return {
    tutor,
    coTutor,
    ana,
    roomId: room.id,
    problemId: problem.id,
    sessionId: session.id,
  };
}

test.describe('E2E Full-Stack: lacunas de cobertura de observações (#612)', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('valida histórico somente leitura sob demanda, 403 real de co-tutor e isolamento do aluno no Planning Poker', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    const scenario = await createObservationScenario(request);
    const baseSessionUrl = `/turmas/${scenario.roomId}/problemas/${scenario.problemId}/sessoes/${scenario.sessionId}`;

    try {
      // 1. Histórico de avaliações: carregamento sob demanda e modo somente leitura
      await switchSession(page, scenario.tutor);

      let obsCalls = 0;
      let catalogCalls = 0;
      const trackHistoryRequests = (req: { url: () => string }) => {
        const pathname = new URL(req.url()).pathname;
        if (pathname.includes('/observacoes')) obsCalls += 1;
        if (pathname === '/api/marcacoes') catalogCalls += 1;
      };
      page.on('request', trackHistoryRequests);

      await page.goto(`${baseSessionUrl}/historico`);
      await expect(page.getByRole('button', { name: 'Ajustar nota de Ana Souza' })).toBeVisible({
        timeout: 10_000,
      });
      expect(obsCalls).toBe(0);

      await page.getByRole('button', { name: 'Ajustar nota de Ana Souza' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      const accordionToggle = dialog.getByRole('button', { name: /Observações da sessão/i });
      await expect(accordionToggle).toBeVisible({ timeout: 10_000 });
      await accordionToggle.click();

      const obsRegion = dialog.getByRole('region', { name: 'Observações da sessão' });
      await expect(obsRegion.getByLabel('2 marcações')).toHaveText('2');
      await expect(obsRegion.getByRole('listitem').getByText('Atraso')).toBeVisible();
      await expect(
        obsRegion.getByRole('button', { name: /Aumentar|Diminuir|Marcar|Outras marcações/i }),
      ).toHaveCount(0);
      expect(obsCalls).toBeGreaterThan(0);
      expect(catalogCalls).toBe(0);
      page.off('request', trackHistoryRequests);

      // 2. Co-tutor recebe 403 real ao tentar desfazer marcação criada pelo titular e faz rollback
      await switchSession(page, scenario.coTutor);
      await page.goto(`${baseSessionUrl}/avaliar/${scenario.ana.id}/marcacoes`);

      await expect(page.getByText('2 marcações')).toBeVisible({ timeout: 10_000 });
      await page.getByRole('button', { name: 'Diminuir Atraso' }).click();

      await expect(page.getByRole('alert')).toContainText(
        'Só quem registrou a observação pode desfazê-la.',
        { timeout: 10_000 },
      );
      await expect(page.getByText('2 marcações')).toBeVisible();

      // 3. Visão do aluno no Planning Poker não exibe nem consulta observações/marcações
      await switchSession(page, scenario.ana);

      let studentObsRequests = 0;
      const trackStudentRequests = (req: { url: () => string }) => {
        const pathname = new URL(req.url()).pathname;
        if (pathname.includes('/observacoes') || pathname.includes('/marcacoes')) {
          studentObsRequests += 1;
        }
      };
      page.on('request', trackStudentRequests);

      await page.goto(`${baseSessionUrl}/planning-poker`);
      await expect(page.getByText('João Silva')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('button', { name: /Observações da sessão/i })).toHaveCount(0);
      await expect(page.getByText(/Marcações/i)).toHaveCount(0);
      expect(studentObsRequests).toBe(0);
      page.off('request', trackStudentRequests);
    } finally {
      await send(request, scenario.tutor.token, 'DELETE', `/salas/${scenario.roomId}`);
    }
  });
});
