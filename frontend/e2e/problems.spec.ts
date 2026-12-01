import { test, expect } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

interface CreatedRoom {
  id: string;
}

interface CreatedProblem {
  id: string;
  titulo: string;
}

interface CreatedSession {
  id: string;
}

test.describe.configure({ mode: 'serial' });

test.describe('Problem Deletion Flow (ManageProblemsPage Full-Stack E2E)', () => {
  const suffix = Date.now();
  const linkedProblemTitle = `E2E Problema Com Sessão ${suffix}`;
  const freeProblemTitle = `E2E Problema Livre ${suffix}`;
  const errorProblemTitle = `E2E Problema Erro ${suffix}`;

  let carlos: AuthSession;
  let room: CreatedRoom;
  let linkedProblem: CreatedProblem;
  let linkedSession: CreatedSession;
  let freeProblem: CreatedProblem;
  let errorProblem: CreatedProblem;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');

    room = await apiRequest<CreatedRoom>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Problemas Sala ${suffix}`,
        codigoDisciplina: 'EXA801',
        semestre: '2026.2',
      }),
    });

    linkedProblem = await apiRequest<CreatedProblem>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: linkedProblemTitle,
        descricao: 'Problema com sessão vinculada.',
        dataInicio: '01-08-2026',
        dataFim: '15-08-2026',
      }),
    });

    linkedSession = await apiRequest<CreatedSession>(
      carlos.token,
      `/salas/${room.id}/problemas/${linkedProblem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: `Sessão Vinculada ${suffix}`,
          descricao: 'Impede exclusão do problema.',
          data: '05-08-2026',
        }),
      },
    );

    freeProblem = await apiRequest<CreatedProblem>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: freeProblemTitle,
        descricao: 'Problema sem sessões vinculadas.',
        dataInicio: '16-08-2026',
        dataFim: '30-08-2026',
      }),
    });

    errorProblem = await apiRequest<CreatedProblem>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: errorProblemTitle,
        descricao: 'Problema usado para validar erros de API.',
        dataInicio: '01-09-2026',
        dataFim: '15-09-2026',
      }),
    });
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
    if (linkedSession && linkedProblem) {
      await cleanup(`/salas/${room.id}/problemas/${linkedProblem.id}/sessoes/${linkedSession.id}`);
    }
    if (linkedProblem) await cleanup(`/salas/${room.id}/problemas/${linkedProblem.id}`);
    if (freeProblem) await cleanup(`/salas/${room.id}/problemas/${freeProblem.id}`);
    if (errorProblem) await cleanup(`/salas/${room.id}/problemas/${errorProblem.id}`);
    await cleanup(`/salas/${room.id}`);
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, carlos);
    await page.goto(`/turmas/${room.id}/problemas/gerenciar`);
    await expect(page.getByRole('heading', { level: 3, name: linkedProblemTitle })).toBeVisible();
  });

  test('should block deletion with warning and Entendi button when problem has linked sessions', async ({
    page,
  }) => {
    const deleteBtn = page.getByRole('button', { name: `Excluir ${linkedProblemTitle}` });
    await expect(deleteBtn).toBeVisible();
    await deleteBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('heading', { name: 'Não é possível excluir o problema' }),
    ).toBeVisible();
    await expect(dialog.getByText(linkedProblemTitle)).toBeVisible();
    await expect(dialog.getByText(/1 sessão vinculada/i)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Sim, excluir problema' })).not.toBeVisible();

    await dialog.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: linkedProblemTitle })).toBeVisible();
  });

  test('should safely cancel deletion without removing problem', async ({ page }) => {
    await page.getByRole('button', { name: `Excluir ${freeProblemTitle}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Excluir problema?' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancelar' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: freeProblemTitle })).toBeVisible();
  });

  test('should close deletion modal when pressing Escape key', async ({ page }) => {
    await page.getByRole('button', { name: `Excluir ${freeProblemTitle}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: freeProblemTitle })).toBeVisible();
  });

  test('should successfully delete problem with zero sessions via real API and persist', async ({
    page,
  }) => {
    await page.getByRole('button', { name: `Excluir ${freeProblemTitle}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Excluir problema?' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Sim, excluir problema' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('Problema excluído com sucesso!')).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: freeProblemTitle })).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: linkedProblemTitle })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 3, name: freeProblemTitle })).not.toBeVisible();
  });

  test('should display error notification and keep problem if deletion API returns 403', async ({
    page,
  }) => {
    // Force 403 ONLY on DELETE to test defensive UI error handling
    await page.route(`**/api/salas/${room.id}/problemas/${errorProblem.id}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Apenas o professor responsável pela sala pode excluir o problema.',
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: `Excluir ${errorProblemTitle}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Sim, excluir problema' }).click();

    await expect(dialog.getByRole('alert')).toContainText(
      'Apenas o professor responsável pela sala pode excluir o problema.',
    );
    await expect(page.getByRole('heading', { level: 3, name: errorProblemTitle })).toBeVisible();
  });

  test('should display contextual message when deletion API returns 409 Conflict race', async ({
    page,
  }) => {
    // Force 409 Conflict race ONLY on DELETE to test contextual details message
    await page.route(`**/api/salas/${room.id}/problemas/${errorProblem.id}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 409,
            message: 'O problema não pode ser excluído pois possui registros vinculados.',
            error: 'Conflict',
            detalhes: {
              sessoes: 2,
              feedbacks: 1,
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: `Excluir ${errorProblemTitle}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Sim, excluir problema' }).click();

    await expect(dialog.getByRole('alert')).toContainText(
      'Não é possível excluir: existem 2 sessões e 1 feedback vinculados a este problema.',
    );
    await expect(
      dialog.getByRole('heading', { name: 'Não é possível excluir o problema' }),
    ).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Entendi' })).toBeVisible();
  });
});
