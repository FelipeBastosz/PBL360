import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedShell } from './helpers/terms';

const TUTOR_SESSION = {
  token: 'mock-tutor-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-1',
    nome: 'Carlos Silva',
    email: 'carlos@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const ROOM = {
  id: 'room-1',
  nome: 'Engenharia de Software - TP01',
  codigoDisciplina: 'EXA801',
  semestre: '2026.2',
  codigoSala: 'ABC123',
  professorResponsavelId: 'tutor-1',
  totalAlunos: 10,
};

const PROBLEM = {
  id: 'prob-1',
  titulo: 'Problema 1',
  ordem: 1,
};

const SESSION = {
  id: 'sess-1',
  titulo: 'Sessão 1',
  descricao: 'Abertura inicial',
  data: '10-11-2026',
  ordem: 1,
  status: 'ABERTA',
};

async function setupTutor(page: Page) {
  await page.addInitScript((session) => {
    localStorage.setItem('pbl360.session', JSON.stringify(session));
  }, TUTOR_SESSION);
  await mockAuthenticatedShell(page);
}

test.describe('Edit Room, Problem, and Session Flows', () => {
  test('edits room class name and semester on /turmas/:id/editar', async ({ page }) => {
    await setupTutor(page);
    let patchPayload: { nome: string; semestre: string } | null = null;

    await page.route('**/api/salas', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([ROOM]),
      }),
    );

    await page.route('**/api/salas/room-1', async (route) => {
      if (route.request().method() === 'PATCH') {
        patchPayload = route.request().postDataJSON() as { nome: string; semestre: string };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ...ROOM, ...patchPayload }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ROOM),
      });
    });

    await page.goto('/turmas/room-1/editar');

    await expect(page.getByLabel('Código da Disciplina')).toBeDisabled();
    await expect(page.getByRole('textbox', { name: 'Código de Acesso' })).toHaveValue('ABC123');

    await page.getByLabel('Turma').fill('TP02');
    await page.getByLabel('Semestre').fill('2027.1');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(page).toHaveURL(/\/turmas\/gerenciar/);
    await expect(page.getByText('Turma atualizada com sucesso!')).toBeVisible();
    expect(patchPayload).toEqual({
      nome: 'Engenharia de Software - TP02',
      semestre: '2027.1',
    });
  });

  test('edits a problem title from ManageProblemsPage modal and updates the list', async ({
    page,
  }) => {
    await setupTutor(page);
    let putPayload: { title: string } | null = null;

    await page.route('**/api/salas/room-1', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ROOM) }),
    );
    await page.route('**/api/salas/room-1/problemas', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([PROBLEM]),
      }),
    );
    await page.route('**/api/salas/room-1/problemas/prob-1', async (route) => {
      if (route.request().method() === 'PUT') {
        putPayload = route.request().postDataJSON() as { title: string };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ...PROBLEM, titulo: putPayload.title }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(PROBLEM),
      });
    });

    await page.goto('/turmas/room-1/problemas/gerenciar');

    await page.getByRole('button', { name: 'Editar Problema 1' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Editar Problema' })).toBeVisible();

    await dialog.getByLabel('Título do Problema').fill('Problema 1 — Revisado');
    await dialog.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Problema 1 — Revisado' })).toBeVisible();
    expect(putPayload).toEqual({ title: 'Problema 1 — Revisado' });
  });

  test('edits a session title, description, and date from ManageSessionsPage modal', async ({
    page,
  }) => {
    await setupTutor(page);
    let putPayload: { titulo: string; descricao: string | null; data: string } | null = null;

    await page.route('**/api/salas/room-1/problemas/prob-1', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(PROBLEM),
      }),
    );
    await page.route('**/api/salas/room-1/problemas/prob-1/sessoes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([SESSION]),
      }),
    );
    await page.route('**/api/salas/room-1/problemas/prob-1/sessoes/sess-1', async (route) => {
      putPayload = route.request().postDataJSON() as {
        titulo: string;
        descricao: string | null;
        data: string;
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...SESSION, ...putPayload }),
      });
    });

    await page.goto('/turmas/room-1/problemas/prob-1/sessoes/gerenciar');

    await page.getByRole('button', { name: 'Editar Sessão 1' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Editar Sessão' })).toBeVisible();

    await dialog.getByLabel('Título da Sessão').fill('Sessão 1 — Abertura Atualizada');
    await dialog.getByLabel('Descrição da Sessão').fill('Nova descrição da sessão');
    await dialog.getByLabel('Data da Sessão').fill('15/11/2026');
    await dialog.getByRole('button', { name: 'Salvar alterações' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Sessão atualizada com sucesso!')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Sessão 1 — Abertura Atualizada' }),
    ).toBeVisible();
    expect(putPayload).toEqual({
      titulo: 'Sessão 1 — Abertura Atualizada',
      descricao: 'Nova descrição da sessão',
      data: '15-11-2026',
    });
  });
});
