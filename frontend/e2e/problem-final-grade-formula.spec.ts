import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedShell } from './helpers/terms';

const TUTOR_SESSION = {
  token: 'mock-jwt-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-1',
    nome: 'Carlos Silva',
    email: 'carlos@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const DEFAULT_FORMULA = {
  padrao: true,
  versao: 1,
  sessoes: [
    { sessaoId: 's1', rotulo: 'Sessão 1 — Abertura', peso: 1 },
    { sessaoId: 's2', rotulo: 'Sessão 2 — Fechamento', peso: 1 },
  ],
};

async function setupTutor(page: Page) {
  await page.addInitScript((session) => {
    localStorage.setItem('pbl360.session', JSON.stringify(session));
  }, TUTOR_SESSION);
  await mockAuthenticatedShell(page);
  await page.route('**/api/sessoes/*/liberacoes**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        autoavaliacao: { liberada: false, enviadas: 0 },
        pares: { liberada: false, enviadas: 0 },
      }),
    }),
  );
}

test.describe('Problem Final Grade Formula Page', () => {
  test('adjusts session weights, switches from simple to weighted average, and saves formula', async ({
    page,
  }) => {
    await setupTutor(page);
    let savedPayload: { sessoes: Array<{ sessaoId: string; peso: number }> } | null = null;

    await page.route('**/api/salas/room-1/problemas/prob-1/formula-final', async (route) => {
      if (route.request().method() === 'PUT') {
        savedPayload = route.request().postDataJSON() as {
          sessoes: Array<{ sessaoId: string; peso: number }>;
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            padrao: false,
            versao: 2,
            sessoes: [
              { sessaoId: 's1', rotulo: 'Sessão 1 — Abertura', peso: 1 },
              { sessaoId: 's2', rotulo: 'Sessão 2 — Fechamento', peso: 3 },
            ],
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(DEFAULT_FORMULA),
      });
    });

    await page.goto('/turmas/room-1/problemas/prob-1/formula');

    await expect(page.getByText('Média simples', { exact: true })).toBeVisible();
    await expect(page.getByText('50,0% da nota')).toHaveCount(2);

    const increaseS2 = page.getByRole('button', { name: 'Aumentar nota de Sessão 2 — Fechamento' });
    await increaseS2.click();
    await increaseS2.click();

    await expect(page.getByText('Média ponderada')).toBeVisible();
    await expect(page.getByText('25,0% da nota')).toBeVisible();
    await expect(page.getByText('75,0% da nota')).toBeVisible();

    await page.getByRole('button', { name: 'Salvar fórmula' }).click();
    await expect(page.getByText('Fórmula da nota final salva com sucesso.')).toBeVisible();
    expect(savedPayload).toEqual({
      sessoes: [
        { sessaoId: 's1', peso: 1 },
        { sessaoId: 's2', peso: 3 },
      ],
    });
  });

  test('restores default simple average and shows error toast when save fails', async ({
    page,
  }) => {
    await setupTutor(page);

    await page.route('**/api/salas/room-1/problemas/prob-1/formula-final', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 500, message: 'Erro ao salvar.' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          padrao: false,
          versao: 2,
          sessoes: [
            { sessaoId: 's1', rotulo: 'Sessão 1 — Abertura', peso: 1 },
            { sessaoId: 's2', rotulo: 'Sessão 2 — Fechamento', peso: 3 },
          ],
        }),
      });
    });

    await page.route(
      '**/api/salas/room-1/problemas/prob-1/formula-final/restaurar-padrao',
      (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(DEFAULT_FORMULA),
        }),
    );

    await page.goto('/turmas/room-1/problemas/prob-1/formula');

    await expect(page.getByText('Média ponderada')).toBeVisible();
    await page.getByRole('button', { name: 'Salvar fórmula' }).click();
    await expect(page.getByText('Erro ao salvar a fórmula da nota final.')).toBeVisible();

    await page.getByRole('button', { name: 'Restaurar padrão' }).click();
    await expect(page.getByText('Média simples restaurada com sucesso.')).toBeVisible();
    await expect(page.getByText('Média simples', { exact: true })).toBeVisible();
    await expect(page.getByText('50,0% da nota')).toHaveCount(2);
  });

  test('displays empty state when problem has no sessions registered', async ({ page }) => {
    await setupTutor(page);
    await page.route('**/api/salas/room-1/problemas/prob-1/formula-final', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ padrao: true, versao: null, sessoes: [] }),
      }),
    );

    await page.goto('/turmas/room-1/problemas/prob-1/formula');

    await expect(page.getByText('Nenhuma sessão cadastrada para este problema.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar fórmula' })).toHaveCount(0);
  });
});
