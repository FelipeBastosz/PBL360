import { test, expect, type Page } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

interface CreatedRoom {
  id: string;
  codigoSala: string;
}

interface CreatedResource {
  id: string;
}

test.describe.configure({ mode: 'serial' });

test.describe('Session Final Score Formula (Full-Stack E2E)', () => {
  const suffix = Date.now();
  let carlos: AuthSession;
  let ana: AuthSession;
  let room: CreatedRoom;
  let problem: CreatedResource;
  let session1: CreatedResource;
  let session2: CreatedResource;
  let formulasUrl1: string;
  let formulasUrl2: string;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
    ana = await signInViaApi('20240001@discente.uefs.br');

    room = await apiRequest<CreatedRoom>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Fórmula Sessão ${suffix}`,
        codigoDisciplina: 'EXA801',
        semestre: '2026.2',
      }),
    });

    await apiRequest(ana.token, '/salas/ingressar/codigo', {
      method: 'POST',
      body: JSON.stringify({ codigoSala: room.codigoSala }),
    });

    problem = await apiRequest<CreatedResource>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: `E2E Fórmula Problema ${suffix}`,
        descricao: 'Problema para testes de fórmula da nota final da sessão.',
        dataInicio: '01-08-2026',
        dataFim: '15-08-2026',
      }),
    });

    session1 = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: `Sessão 1 ${suffix}`,
          descricao: 'Abertura.',
          data: '02-08-2026',
        }),
      },
    );

    session2 = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: `Sessão 2 ${suffix}`,
          descricao: 'Fechamento.',
          data: '08-08-2026',
        }),
      },
    );

    formulasUrl1 = `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session1.id}/formulas`;
    formulasUrl2 = `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session2.id}/formulas`;
  });

  test.afterAll(async () => {
    if (!carlos || !room) return;
    try {
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' });
    } catch {
      // ignore cleanup failures
    }
  });

  async function openFinalScoreTab(page: Page, url = formulasUrl1) {
    await applySession(page, carlos);
    await page.goto(url);
    await page.getByRole('button', { name: 'Fórmula da Nota Final' }).click();
    await expect(page.getByRole('textbox', { name: 'Nota de Desempenho na Sessão' })).toBeVisible();
  }

  test('redirects unauthenticated users to login', async ({ page }) => {
    await page.goto(formulasUrl1);
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('loads tabs, switches to final score formula and navigates back', async ({ page }) => {
    await applySession(page, carlos);
    await page.goto(`/turmas/${room.id}/problemas/${problem.id}/sessoes`);
    await page.goto(formulasUrl1);
    await page.getByRole('button', { name: 'Fórmula da Nota Final' }).click();

    await expect(page.getByRole('heading', { name: 'Fórmulas', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fórmulas de Desempenho' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fórmula da Nota Final' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Nota de Desempenho na Sessão' })).toHaveValue(
      '7,0',
    );
    await expect(page.getByRole('textbox', { name: 'Nota de Desempenho no Cargo' })).toHaveValue(
      '3,0',
    );
    await expect(
      page.getByText(
        'Ajuste automático: a soma dos pesos é sempre mantida em 10,0 (mínimo de 1,0 por peso).',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Restaurar padrão' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar fórmula' })).toBeVisible();

    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page).toHaveURL(`/turmas/${room.id}/problemas/${problem.id}/sessoes`);
  });

  test('enforces auto-adjust weights, bounds, clamping, input resilience, and tab state', async ({
    page,
  }) => {
    await openFinalScoreTab(page);

    const sessionInput = page.getByRole('textbox', { name: 'Nota de Desempenho na Sessão' });
    const roleInput = page.getByRole('textbox', { name: 'Nota de Desempenho no Cargo' });
    const incSessionBtn = page.getByRole('button', {
      name: 'Aumentar nota de Desempenho na Sessão',
    });
    const decSessionBtn = page.getByRole('button', {
      name: 'Diminuir nota de Desempenho na Sessão',
    });
    const incRoleBtn = page.getByRole('button', { name: 'Aumentar nota de Desempenho no Cargo' });

    await incSessionBtn.click();
    await expect(sessionInput).toHaveValue('8,0');
    await expect(roleInput).toHaveValue('2,0');

    await decSessionBtn.click();
    await expect(sessionInput).toHaveValue('7,0');
    await expect(roleInput).toHaveValue('3,0');

    await roleInput.fill('4,0');
    await roleInput.blur();
    await expect(roleInput).toHaveValue('4,0');
    await expect(sessionInput).toHaveValue('6,0');

    await sessionInput.fill('0');
    await sessionInput.blur();
    await expect(sessionInput).toHaveValue('1,0');
    await expect(roleInput).toHaveValue('9,0');
    await expect(decSessionBtn).toBeDisabled();
    await expect(incRoleBtn).toBeDisabled();

    await sessionInput.fill('15');
    await sessionInput.blur();
    await expect(sessionInput).toHaveValue('9,0');
    await expect(roleInput).toHaveValue('1,0');

    await sessionInput.fill('abc');
    await sessionInput.blur();
    await expect(sessionInput).toHaveValue('9,0');

    await sessionInput.fill('');
    await sessionInput.blur();
    await expect(sessionInput).toHaveValue('1,0');
    await expect(roleInput).toHaveValue('9,0');

    const perfTab = page.getByRole('button', { name: 'Fórmulas de Desempenho' });
    const finalTab = page.getByRole('button', { name: 'Fórmula da Nota Final' });
    await perfTab.click();
    await expect(perfTab).toHaveClass(/border-white/);
    await finalTab.click();
    await expect(finalTab).toHaveClass(/border-white/);
    await expect(sessionInput).toBeVisible();
  });

  test('cancels scope modal without sending PUT, then saves current-only, propagates to following, and restores default', async ({
    page,
  }) => {
    let putCount = 0;
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes(`/sessoes/${session1.id}/formula`)) {
        putCount++;
      }
    });

    await openFinalScoreTab(page, formulasUrl1);

    const sessionInput = page.getByRole('textbox', { name: 'Nota de Desempenho na Sessão' });
    const roleInput = page.getByRole('textbox', { name: 'Nota de Desempenho no Cargo' });

    await page.getByRole('button', { name: 'Aumentar nota de Desempenho na Sessão' }).click();
    await expect(sessionInput).toHaveValue('8,0');
    await expect(roleInput).toHaveValue('2,0');

    await page.getByRole('button', { name: 'Salvar fórmula' }).click();
    await expect(page.getByRole('heading', { name: 'Salvar fórmula da nota' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('heading', { name: 'Salvar fórmula da nota' })).not.toBeVisible();
    expect(putCount).toBe(0);

    // Save current session only
    await page.getByRole('button', { name: 'Salvar fórmula' }).click();
    await page.getByRole('radio', { name: /Aplicar só nesta sessão/i }).click();
    await page.getByRole('button', { name: 'Confirmar e salvar' }).click();
    await expect(page.getByText('Fórmula da nota final salva com sucesso.')).toBeVisible();

    await page.reload();
    await page.getByRole('button', { name: 'Fórmula da Nota Final' }).click();
    await expect(sessionInput).toHaveValue('8,0');
    await expect(roleInput).toHaveValue('2,0');

    // Confirm session 2 kept default 7,0 / 3,0
    await page.goto(formulasUrl2);
    await page.getByRole('button', { name: 'Fórmula da Nota Final' }).click();
    await expect(sessionInput).toHaveValue('7,0');
    await expect(roleInput).toHaveValue('3,0');

    // Save current and following from session 1 (9,0 / 1,0)
    await page.goto(formulasUrl1);
    await page.getByRole('button', { name: 'Fórmula da Nota Final' }).click();
    await page.getByRole('button', { name: 'Aumentar nota de Desempenho na Sessão' }).click();
    await expect(sessionInput).toHaveValue('9,0');
    await page.getByRole('button', { name: 'Salvar fórmula' }).click();
    await page.getByRole('radio', { name: /Nesta e nas seguintes/i }).click();
    await page.getByRole('button', { name: 'Confirmar e salvar' }).click();
    await expect(page.getByText('Fórmula da nota final salva com sucesso.')).toBeVisible();

    // Confirm session 2 received 9,0 / 1,0
    await page.goto(formulasUrl2);
    await page.getByRole('button', { name: 'Fórmula da Nota Final' }).click();
    await expect(sessionInput).toHaveValue('9,0');
    await expect(roleInput).toHaveValue('1,0');

    // Restore default on session 1
    await page.goto(formulasUrl1);
    await page.getByRole('button', { name: 'Fórmula da Nota Final' }).click();
    await page.getByRole('button', { name: 'Restaurar padrão' }).click();
    await expect(page.getByText('Fórmula padrão (7,0 / 3,0) restaurada.')).toBeVisible();
    await expect(sessionInput).toHaveValue('7,0');
    await expect(roleInput).toHaveValue('3,0');
  });

  test('displays real locked warning when session already has submitted evaluations', async ({
    page,
  }) => {
    await apiRequest(carlos.token, `/sessoes/${session2.id}/chamada`, {
      method: 'PUT',
      body: JSON.stringify({
        registros: [{ alunoId: ana.usuario.id, status: 'PRESENTE', lugar: 1, justificativa: null }],
      }),
    });
    const evalData = await apiRequest<{ criterios: Array<{ id: string }> }>(
      carlos.token,
      `/sessoes/${session2.id}/avaliacoes/${ana.usuario.id}`,
    );
    await apiRequest(carlos.token, `/sessoes/${session2.id}/avaliacoes/${ana.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: evalData.criterios.map((c) => ({ criterioId: c.id, nota: 8.0 })),
        enviar: true,
      }),
    });

    await openFinalScoreTab(page, formulasUrl2);
    await page.getByRole('button', { name: 'Diminuir nota de Desempenho na Sessão' }).click();
    await page.getByRole('button', { name: 'Salvar fórmula' }).click();

    await expect(page.getByText('Atenção: esta sessão já possui avaliações')).toBeVisible();
  });

  test('retains open modal when server responds with 500 error', async ({ page }) => {
    await openFinalScoreTab(page, formulasUrl1);

    // Force 500 ONLY on PUT to test error resilience
    await page.route(`**/api/sessoes/${session1.id}/formula`, async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ mensagem: 'Falha interna no servidor.' }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: 'Aumentar nota de Desempenho na Sessão' }).click();
    await page.getByRole('button', { name: 'Salvar fórmula' }).click();
    await page.getByRole('button', { name: 'Confirmar e salvar' }).click();

    await expect(page.getByText('Fórmula da nota final salva com sucesso.')).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'Salvar fórmula da nota' })).toBeVisible();
  });
});
