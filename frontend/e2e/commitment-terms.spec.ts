import { expect, test } from '@playwright/test';
import { loginAsTeacher, skipIfBackendUnavailable } from './helpers/fullstack';

const UNACCEPTED_TUTOR_EMAIL = 'sem-aceite@uefs.br';
const PASSWORD = 'senha-secreta';

const UPDATED_TERM = {
  versao: '9.9',
  titulo: 'Termos de Uso e Política de Privacidade',
  texto: 'Versão atualizada 9.9 dos Termos de Uso e Política de Privacidade do PBL360.',
};

test.describe('E2E Full-Stack: gate de aceite do Termo de Compromisso', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('bloqueia usuário real sem aceite no banco, exige confirmação do checkbox e permite sair', async ({
    page,
  }) => {
    await page.goto('/entrar');
    await page.getByLabel('Email Institucional').fill(UNACCEPTED_TUTOR_EMAIL);
    await page.getByPlaceholder('Informe sua senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page).toHaveURL(/\/turmas/, { timeout: 10_000 });

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(
      dialog.getByRole('heading', {
        name: 'Atualização dos Termos de Uso e Política de Privacidade',
      }),
    ).toBeVisible();

    const confirmButton = dialog.getByRole('button', { name: 'Confirmar' });
    await expect(confirmButton).toBeDisabled();

    await dialog.getByRole('checkbox').check();
    await expect(confirmButton).toBeEnabled();

    await dialog.getByRole('button', { name: 'Sair da conta' }).click();
    await expect(page).toHaveURL(/\/entrar/, { timeout: 10_000 });
    const stored = await page.evaluate(() => localStorage.getItem('pbl360.session'));
    expect(stored).toBeNull();
  });

  test('trata conflito 409 de versão publicada durante a leitura e conclui aceite', async ({
    page,
  }) => {
    await loginAsTeacher(page);

    let termUpdated = false;
    let postCalls = 0;

    // Mocka apenas a corrida de versão publicada (409) para testar a resiliência sem mutar o banco.
    await page.route('**/api/termos-compromisso/vigente', async (route) => {
      if (!termUpdated) {
        await route.continue();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(UPDATED_TERM),
      });
    });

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
            versaoAceita: UPDATED_TERM.versao,
            aceitoEm: new Date().toISOString(),
            versaoVigente: UPDATED_TERM.versao,
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          aceito: false,
          versaoAceita: '1.1',
          aceitoEm: null,
          versaoVigente: '1.2',
        }),
      });
    });

    await page.goto('/turmas');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Confirmar' }).click();

    await expect(dialog.getByRole('alert').last()).toContainText('Uma nova versão dos Termos');
    await expect(dialog.getByText(UPDATED_TERM.texto)).toBeVisible();
    await expect(dialog.getByRole('checkbox')).not.toBeChecked();

    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Confirmar' }).click();

    await expect(dialog).toHaveCount(0);
    expect(postCalls).toBe(2);
  });

  test('exibe erro em falha 500 na consulta de termos e recupera contra a API real via retry', async ({
    page,
  }) => {
    await loginAsTeacher(page);

    let shouldFail = true;
    await page.route('**/api/usuarios/meu-aceite-termo', async (route) => {
      if (shouldFail) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 500, message: 'Erro interno.' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/turmas');

    await expect(
      page.getByRole('heading', { name: 'Não foi possível verificar os termos' }),
    ).toBeVisible({ timeout: 10_000 });

    shouldFail = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();

    await expect(
      page.getByRole('heading', { name: 'Não foi possível verificar os termos' }),
    ).toHaveCount(0);
    await expect(page).toHaveURL(/\/turmas/);
  });
});
