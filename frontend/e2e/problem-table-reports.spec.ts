import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedShell } from './helpers/terms';

type Role = 'PROFESSOR' | 'ALUNO';

const mockRoom = {
  id: 'sala-1',
  nome: 'Turma A - ES',
  semestre: '2026.1',
  codigoDisciplina: 'ES101',
  codigoSala: 'SALA-01',
  professorResponsavelId: 'prof-1',
  ativo: true,
  criadoEm: '2026-01-10T10:00:00.000Z',
  totalAlunos: 20,
  totalProblemas: 2,
};

const mockProblem = {
  id: 'prob-1',
  salaId: 'sala-1',
  titulo: 'Problema 1 - Prontuário',
  descricao: 'Descrição do problema.',
  ordem: 1,
  dataInicio: '2026-04-01T00:00:00.000Z',
  dataFim: '2026-04-30T00:00:00.000Z',
  totalSessoes: 2,
};

const session1 = {
  id: 'sess-1',
  titulo: 'Sessão 1',
  descricao: null,
  data: '2026-04-10',
  ordem: 1,
  status: 'CONCLUIDA',
};

const session2 = {
  id: 'sess-2',
  titulo: 'Sessão 2',
  descricao: null,
  data: '2026-04-17',
  ordem: 2,
  status: 'PENDENTE',
};

const report1 = {
  id: 'rep-1',
  nomeArquivo: 'relatorio-mesa-s1.pdf',
  tipo: 'application/pdf',
  tamanho: 1024,
  categoria: 'RELATORIO_MESA',
  enviadoPor: { id: 'aluno-1', nome: 'Ana Souza' },
  enviadoEm: '2026-04-10T15:00:00.000Z',
  sessao: { id: 'sess-1', titulo: 'Sessão 1', data: '2026-04-10', ordem: 1 },
  urlDownload: '/api/sessoes/sess-1/anexos/rep-1',
};

const report2 = {
  id: 'rep-2',
  nomeArquivo: 'relatorio-mesa-s2.pdf',
  tipo: 'application/pdf',
  tamanho: 2048,
  categoria: 'RELATORIO_MESA',
  enviadoPor: { id: 'aluno-2', nome: 'Bruno Lima' },
  enviadoEm: '2026-04-10T16:00:00.000Z',
  sessao: { id: 'sess-1', titulo: 'Sessão 1', data: '2026-04-10', ordem: 1 },
  urlDownload: '/api/sessoes/sess-1/anexos/rep-2',
};

async function seedSession(page: Page, role: Role) {
  await page.addInitScript((userRole: Role) => {
    localStorage.setItem(
      'pbl360.session',
      JSON.stringify({
        token: 'mock-auth-token',
        expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        usuario: {
          id: userRole === 'PROFESSOR' ? 'prof-1' : 'aluno-1',
          nome: userRole === 'PROFESSOR' ? 'Carlos Silva' : 'Ana Souza',
          email: userRole === 'PROFESSOR' ? 'carlos@uefs.br' : 'ana@discente.uefs.br',
          tipo: userRole,
          possuiFoto: false,
          ativo: true,
        },
      }),
    );
  }, role);
}

async function setupRoutes(
  page: Page,
  options: {
    role: Role;
    sessions?: (typeof session1)[];
    reports?: (typeof report1)[];
  },
) {
  await seedSession(page, options.role);
  await mockAuthenticatedShell(page);

  const sessions = options.sessions ?? [session2, session1];
  const reports = options.reports ?? [report1];

  await page.route(/\/api\/salas\/sala-1$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockRoom),
    }),
  );

  await page.route(/\/api\/salas\/minhas$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          salaId: 'sala-1',
          nome: mockRoom.nome,
          codigoSala: mockRoom.codigoSala,
          codigoDisciplina: mockRoom.codigoDisciplina,
          semestre: mockRoom.semestre,
          ingressouEm: '2026-02-01T10:00:00.000Z',
        },
      ]),
    }),
  );

  await page.route(/\/api\/salas\/sala-1\/problemas$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([mockProblem]),
    }),
  );

  await page.route(/\/api\/salas\/sala-1\/problemas\/prob-1$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockProblem),
    }),
  );

  await page.route(/\/api\/salas\/sala-1\/problemas\/prob-1\/sessoes$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(sessions),
    }),
  );

  await page.route(/\/api\/salas\/sala-1\/sessoes$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        ...sessions.map((s) => ({
          ...s,
          problemaId: 'prob-1',
          problemaTitulo: mockProblem.titulo,
        })),
        {
          id: 'sess-other',
          titulo: 'Sessão de Outro Problema',
          data: '2026-04-24',
          ordem: 1,
          status: 'PENDENTE',
          problemaId: 'prob-2',
          problemaTitulo: 'Problema 2',
        },
      ]),
    }),
  );

  await page.route(/\/api\/salas\/sala-1\/problemas\/prob-1\/relatorios-mesa$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(reports),
    }),
  );
}

test.describe('Relatórios de mesa por problema', () => {
  test('professor acessa pelo problema, visualiza sessões em ordem cronológica e volta', async ({
    page,
  }) => {
    await setupRoutes(page, { role: 'PROFESSOR' });

    await page.goto('/turmas/sala-1/problemas/prob-1');
    await page.getByRole('button', { name: /Relatórios de Mesa/i }).click();

    await expect(page).toHaveURL(/\/turmas\/sala-1\/problemas\/prob-1\/relatorios-mesa$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Relatórios de Mesa' })).toBeVisible();
    await expect(page.getByText('Problema 1 - Prontuário · Turma A - ES')).toBeVisible();

    const headings = page.getByRole('heading', { level: 2 });
    await expect(headings).toHaveCount(2);
    await expect(headings.nth(0)).toContainText('Sessão 1');
    await expect(headings.nth(1)).toContainText('Sessão 2');

    const session1Section = page.locator('section', { hasText: 'Sessão 1' });
    await expect(session1Section.getByText('relatorio-mesa-s1.pdf')).toBeVisible();
    await expect(session1Section.getByText(/Enviado por Ana/)).toBeVisible();
    await expect(
      session1Section.getByRole('button', { name: 'Baixar relatorio-mesa-s1.pdf' }),
    ).toBeVisible();
    await expect(session1Section.getByRole('link', { name: 'Abrir sessão' })).toHaveAttribute(
      'href',
      '/turmas/sala-1/problemas/prob-1/sessoes/sess-1',
    );
    await expect(
      session1Section.getByRole('button', { name: 'Excluir relatorio-mesa-s1.pdf' }),
    ).toHaveCount(0);

    const session2Section = page.locator('section', { hasText: 'Sessão 2' });
    await expect(
      session2Section.getByText('Nenhum relatório de mesa anexado nesta sessão.'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page).toHaveURL(/\/turmas\/sala-1\/problemas\/prob-1$/);
  });

  test('professor baixa relatório de mesa e vê erro quando o download falha', async ({ page }) => {
    await setupRoutes(page, { role: 'PROFESSOR', reports: [report1, report2] });

    await page.route(/\/api\/sessoes\/sess-1\/anexos\/rep-1$/, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        body: '%PDF-1.4 mock table report',
      }),
    );

    await page.route(/\/api\/sessoes\/sess-1\/anexos\/rep-2$/, (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Falha ao baixar o arquivo.' }),
      }),
    );

    await page.goto('/turmas/sala-1/problemas/prob-1/relatorios-mesa');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar relatorio-mesa-s1.pdf' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('relatorio-mesa-s1.pdf');

    await page.getByRole('button', { name: 'Baixar relatorio-mesa-s2.pdf' }).click();
    await expect(
      page.getByText('Ocorreu um erro inesperado no servidor. Tente novamente em instantes.'),
    ).toBeVisible();
  });

  test('aluno acessa relatórios de mesa pelo problema e vê apenas sessões do problema atual', async ({
    page,
  }) => {
    await setupRoutes(page, { role: 'ALUNO', sessions: [session1] });

    await page.goto('/turmas/sala-1/problemas/prob-1');

    await expect(page.getByRole('button', { name: /Relatórios de Mesa/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Relatório Final/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Fórmulas/i })).toHaveCount(0);

    await page.getByRole('button', { name: /Relatórios de Mesa/i }).click();

    await expect(page).toHaveURL(/\/turmas\/sala-1\/problemas\/prob-1\/relatorios-mesa$/);
    await expect(page.getByRole('heading', { level: 2, name: /Sessão 1/ })).toBeVisible();
    await expect(page.getByText('relatorio-mesa-s1.pdf')).toBeVisible();
    await expect(page.getByText('Sessão de Outro Problema')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Excluir/ })).toHaveCount(0);
  });

  test('exibe estado vazio quando o problema não possui sessões', async ({ page }) => {
    await setupRoutes(page, { role: 'PROFESSOR', sessions: [], reports: [] });

    await page.goto('/turmas/sala-1/problemas/prob-1/relatorios-mesa');

    await expect(page.getByText('Nenhuma sessão cadastrada neste problema.')).toBeVisible();
  });

  test('exibe alerta de erro ao falhar o carregamento e recupera ao tentar novamente', async ({
    page,
  }) => {
    await setupRoutes(page, { role: 'PROFESSOR', sessions: [session1], reports: [report1] });

    let shouldFail = true;
    await page.route(/\/api\/salas\/sala-1\/problemas\/prob-1\/relatorios-mesa$/, (route) => {
      if (shouldFail) {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Erro ao carregar relatórios de mesa.' }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([report1]),
      });
    });

    await page.goto('/turmas/sala-1/problemas/prob-1/relatorios-mesa');

    await expect(
      page.getByText('Ocorreu um erro inesperado no servidor. Tente novamente em instantes.'),
    ).toBeVisible();

    shouldFail = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();

    await expect(page.getByText('relatorio-mesa-s1.pdf')).toBeVisible();
  });
});
