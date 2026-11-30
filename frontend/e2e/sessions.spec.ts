import { test, expect } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

interface CreatedResource {
  id: string;
}

test.describe.configure({ mode: 'serial' });

test.describe('Session Deletion Flow & Conflict Handling (ManageSessionsPage Full-Stack E2E)', () => {
  const suffix = Date.now();
  const conflictSessionTitle = `E2E Sessão Conflito ${suffix}`;
  const deletableSessionTitle = `E2E Sessão Excluir ${suffix}`;

  let carlos: AuthSession;
  let room: CreatedResource;
  let problem: CreatedResource;
  let conflictSession: CreatedResource;
  let deletableSession: CreatedResource;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');

    room = await apiRequest<CreatedResource>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Sessões Sala ${suffix}`,
        codigoDisciplina: 'EXA801',
        semestre: '2026.2',
      }),
    });

    problem = await apiRequest<CreatedResource>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: `E2E Sessões Problema ${suffix}`,
        descricao: 'Problema para testes de exclusão de sessão.',
        dataInicio: '01-08-2026',
        dataFim: '15-08-2026',
      }),
    });

    conflictSession = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: conflictSessionTitle,
          descricao: 'Sessão para testar erro 409 de conflito.',
          data: '02-08-2026',
        }),
      },
    );

    deletableSession = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: deletableSessionTitle,
          descricao: 'Sessão livre para exclusão real.',
          data: '04-08-2026',
        }),
      },
    );
  });

  test.afterAll(async () => {
    if (!carlos || !room) return;
    const cleanup = async (path: string) => {
      try {
        await apiRequest(carlos.token, path, { method: 'DELETE' });
      } catch {
        // ignore already deleted
      }
    };
    if (problem && conflictSession) {
      await cleanup(`/salas/${room.id}/problemas/${problem.id}/sessoes/${conflictSession.id}`);
    }
    if (problem && deletableSession) {
      await cleanup(`/salas/${room.id}/problemas/${problem.id}/sessoes/${deletableSession.id}`);
    }
    if (problem) await cleanup(`/salas/${room.id}/problemas/${problem.id}`);
    await cleanup(`/salas/${room.id}`);
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, carlos);
    await page.goto(`/turmas/${room.id}/problemas/${problem.id}/sessoes/gerenciar`);
    await expect(page.getByRole('heading', { level: 3, name: conflictSessionTitle })).toBeVisible();
  });

  test('should display contextual message when session deletion returns 409 Conflict with detalhes', async ({
    page,
  }) => {
    // Force 409 Conflict race ONLY on DELETE to test contextual details message
    await page.route(
      `**/api/salas/${room.id}/problemas/${problem.id}/sessoes/${conflictSession.id}`,
      async (route) => {
        if (route.request().method() === 'DELETE') {
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 409,
              message: 'A sessão não pode ser excluída pois possui registros vinculados.',
              error: 'Conflict',
              detalhes: {
                feedbacks: 3,
                avaliacoes: 5,
              },
            }),
          });
          return;
        }
        await route.continue();
      },
    );

    const deleteBtn = page.getByRole('button', { name: `Excluir ${conflictSessionTitle}` });
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Excluir sessão?' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Sim, excluir sessão' }).click();

    await expect(dialog.getByRole('alert')).toContainText(
      'Não é possível excluir: existem 3 feedbacks e 5 avaliações vinculados a esta sessão.',
    );
    await expect(
      dialog.getByRole('heading', { name: 'Não é possível excluir a sessão' }),
    ).toBeVisible();

    await dialog.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialog).not.toBeVisible();
  });

  test('should successfully delete session via real API and persist across reload', async ({
    page,
  }) => {
    const deleteBtn = page.getByRole('button', { name: `Excluir ${deletableSessionTitle}` });
    await deleteBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Sim, excluir sessão' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('Sessão excluída com sucesso!')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: deletableSessionTitle }),
    ).not.toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('heading', { level: 3, name: deletableSessionTitle }),
    ).not.toBeVisible();
  });
});
