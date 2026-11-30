import { expect, test, type Page } from '@playwright/test';

const SESSION = {
  token: 'mock-jwt-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'user-tutor-1',
    nome: 'Carlos Silva',
    email: 'carlos@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const TERM_V12 = {
  versao: '1.2',
  titulo: 'Termos de Uso e Política de Privacidade',
  texto: 'Comprometo-me a utilizar o PBL360 com ética e responsabilidade acadêmica.',
};

const TERM_V13 = {
  versao: '1.3',
  titulo: 'Termos de Uso e Política de Privacidade',
  texto: 'Versão atualizada 1.3 dos Termos de Uso e Política de Privacidade do PBL360.',
};

async function seedSession(page: Page) {
  await page.addInitScript((session) => {
    localStorage.setItem('pbl360.session', JSON.stringify(session));
  }, SESSION);

  await page.route('**/api/usuarios/minhas-preferencias', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ tema: 'CLARO', cor: '#000077' }),
    }),
  );

  await page.route('**/api/salas', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    }),
  );
}

test.describe('Commitment Terms Acceptance Gate', () => {
  test('blocks protected routes until user accepts updated terms and unlocks /turmas', async ({
    page,
  }) => {
    await seedSession(page);

    let accepted = false;
    let submittedVersion: string | null = null;

    await page.route('**/api/termos-compromisso/vigente', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(TERM_V12),
      }),
    );

    await page.route('**/api/usuarios/meu-aceite-termo', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as { versao: string };
        submittedVersion = body.versao;
        accepted = true;
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            aceito: true,
            versaoAceita: body.versao,
            aceitoEm: '2026-11-30T18:00:00.000Z',
            versaoVigente: body.versao,
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          accepted
            ? {
                aceito: true,
                versaoAceita: '1.2',
                aceitoEm: '2026-11-30T18:00:00.000Z',
                versaoVigente: '1.2',
              }
            : {
                aceito: false,
                versaoAceita: '1.1',
                aceitoEm: null,
                versaoVigente: '1.2',
              },
        ),
      });
    });

    await page.goto('/turmas');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('heading', {
        name: 'Atualização dos Termos de Uso e Política de Privacidade',
      }),
    ).toBeVisible();
    await expect(dialog.getByText(TERM_V12.texto)).toBeVisible();

    const confirmButton = dialog.getByRole('button', { name: 'Confirmar' });
    await expect(confirmButton).toBeDisabled();

    await dialog.getByRole('checkbox').check();
    await expect(confirmButton).toBeEnabled();
    await confirmButton.click();

    await expect(dialog).toHaveCount(0);
    expect(submittedVersion).toBe('1.2');
    await expect(page).toHaveURL(/\/turmas/);

    await page.reload();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('reloads latest term version after 409 conflict and completes acceptance', async ({
    page,
  }) => {
    await seedSession(page);

    let termUpdated = false;
    let postCalls = 0;

    await page.route('**/api/termos-compromisso/vigente', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(termUpdated ? TERM_V13 : TERM_V12),
      }),
    );

    await page.route('**/api/usuarios/meu-aceite-termo', async (route) => {
      if (route.request().method() === 'POST') {
        postCalls += 1;
        if (postCalls === 1) {
          termUpdated = true;
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({ statusCode: 409, message: 'Versão desatualizada.' }),
          });
          return;
        }
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            aceito: true,
            versaoAceita: '1.3',
            aceitoEm: '2026-11-30T18:05:00.000Z',
            versaoVigente: '1.3',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          aceito: false,
          versaoAceita: null,
          aceitoEm: null,
          versaoVigente: '1.2',
        }),
      });
    });

    await page.goto('/turmas');

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(TERM_V12.texto)).toBeVisible();
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Confirmar' }).click();

    await expect(dialog.getByRole('alert').last()).toContainText('Uma nova versão dos Termos');
    await expect(dialog.getByText(TERM_V13.texto)).toBeVisible();
    await expect(dialog.getByRole('checkbox')).not.toBeChecked();

    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Confirmar' }).click();

    await expect(dialog).toHaveCount(0);
    expect(postCalls).toBe(2);
  });

  test('allows logging out from pending terms modal without accepting', async ({ page }) => {
    await seedSession(page);

    await page.route('**/api/termos-compromisso/vigente', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(TERM_V12),
      }),
    );

    await page.route('**/api/usuarios/meu-aceite-termo', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          aceito: false,
          versaoAceita: null,
          aceitoEm: null,
          versaoVigente: '1.2',
        }),
      }),
    );

    await page.goto('/turmas');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Sair da conta' }).click();

    await expect(page).toHaveURL(/\/entrar/);
    const stored = await page.evaluate(() => localStorage.getItem('pbl360.session'));
    expect(stored).toBeNull();
  });

  test('recovers via retry button when term acceptance status check fails initially', async ({
    page,
  }) => {
    await seedSession(page);

    let shouldFail = true;
    await page.route('**/api/usuarios/meu-aceite-termo', (route) => {
      if (shouldFail) {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 500, message: 'Erro interno.' }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          aceito: true,
          versaoAceita: '1.2',
          aceitoEm: '2026-11-30T18:00:00.000Z',
          versaoVigente: '1.2',
        }),
      });
    });

    await page.goto('/turmas');

    await expect(
      page.getByRole('heading', { name: 'Não foi possível verificar os termos' }),
    ).toBeVisible();
    shouldFail = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();

    await expect(
      page.getByRole('heading', { name: 'Não foi possível verificar os termos' }),
    ).toHaveCount(0);
    await expect(page).toHaveURL(/\/turmas/);
  });
});
