import { expect, test } from '@playwright/test';
import {
  apiRequest,
  applySession,
  invalidateSessionCache,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2d8AAAAASUVORK5CYII=',
  'base64',
);

const ROBERTO_EMAIL = 'roberto@uefs.br';
const DEFAULT_PASSWORD = 'senha-secreta';
const ROBERTO_ORIGINAL_NAME = 'Roberto Almeida';

test.describe.configure({ mode: 'serial' });

test.describe('E2E Full-Stack: minha conta, foto, senha e logout', () => {
  let roberto: AuthSession;
  let student: AuthSession;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    roberto = await signInViaApi(ROBERTO_EMAIL, DEFAULT_PASSWORD);
    student = await signInViaApi('20240001@discente.uefs.br', DEFAULT_PASSWORD);
  });

  test('edita o nome completo com persistência no banco e restaura o original', async ({
    page,
  }) => {
    await applySession(page, roberto);
    const updatedName = `Roberto E2E ${Date.now().toString().slice(-4)}`;

    try {
      await page.goto('/minha-conta');
      await expect(page.getByText(ROBERTO_EMAIL)).toBeVisible({ timeout: 10_000 });

      await page.getByRole('button', { name: 'Editar nome completo' }).click();
      await page.getByLabel('Editar nome completo').fill(updatedName);
      await page.getByRole('button', { name: 'Salvar' }).click();

      await expect(page.getByText('Nome atualizado com sucesso.')).toBeVisible();
      await page.reload();
      await expect(page.getByText(updatedName)).toBeVisible({ timeout: 10_000 });
    } finally {
      await apiRequest(roberto.token, '/usuarios/meu-perfil', {
        method: 'PATCH',
        body: JSON.stringify({ nome: ROBERTO_ORIGINAL_NAME }),
      }).catch(() => undefined);
    }
  });

  test('envia foto de perfil, confirma persistência após reload e remove a foto', async ({
    page,
  }) => {
    await applySession(page, roberto);

    try {
      await page.goto('/minha-conta');
      await expect(page.getByText(ROBERTO_EMAIL)).toBeVisible({ timeout: 10_000 });

      await page.getByTestId('photo-input').setInputFiles({
        name: 'avatar.png',
        mimeType: 'image/png',
        buffer: TINY_PNG,
      });

      const removeButton = page.getByRole('button', { name: 'Remover foto' });
      await expect(removeButton).toBeVisible({ timeout: 10_000 });

      await page.reload();
      await expect(page.getByRole('button', { name: 'Remover foto' })).toBeVisible({
        timeout: 10_000,
      });

      await page.getByRole('button', { name: 'Remover foto' }).click();
      await expect(page.getByRole('button', { name: 'Remover foto' })).toHaveCount(0);

      await page.reload();
      await expect(page.getByText(ROBERTO_EMAIL)).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('button', { name: 'Remover foto' })).toHaveCount(0);
    } finally {
      await apiRequest(roberto.token, '/usuarios/minha-foto', {
        method: 'DELETE',
      }).catch(() => undefined);
    }
  });

  test('exibe matrícula do aluno e não permite remover foto de aluno', async ({ page }) => {
    await applySession(page, student);
    await page.goto('/minha-conta');

    await expect(page.getByText('20240001', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Remover foto' })).toHaveCount(0);
  });

  test('rejeita senha atual incorreta, altera senha de verdade e restaura a senha padrão', async ({
    page,
  }) => {
    await applySession(page, roberto);
    const temporaryPassword = 'nova-senha-e2e-123';

    try {
      await page.goto('/minha-conta');
      await expect(page.getByText(ROBERTO_EMAIL)).toBeVisible({ timeout: 10_000 });

      await page.getByRole('button', { name: 'Alterar senha' }).click();
      await page.getByPlaceholder('Digite sua senha atual').fill('senha-errada-999');
      await page.getByPlaceholder('Digite sua nova senha').fill(temporaryPassword);
      await page.getByPlaceholder('Repita a nova senha').fill(temporaryPassword);
      await page.getByRole('button', { name: 'Salvar nova senha' }).click();

      await expect(page.getByRole('alert')).toContainText(
        'A senha atual informada está incorreta.',
        { timeout: 10_000 },
      );

      await page.getByPlaceholder('Digite sua senha atual').fill(DEFAULT_PASSWORD);
      await page.getByRole('button', { name: 'Salvar nova senha' }).click();

      await expect(page.getByText('Senha alterada com sucesso.')).toBeVisible({ timeout: 10_000 });
    } finally {
      // Unconditional Node-side restoration: independent of UI toast or page state
      try {
        const tempSession = await signInViaApi(ROBERTO_EMAIL, temporaryPassword, {
          forceFresh: true,
          autoAcceptTerms: false,
        });
        await apiRequest(tempSession.token, '/usuarios/minha-senha', {
          method: 'PATCH',
          body: JSON.stringify({
            senhaAtual: temporaryPassword,
            novaSenha: DEFAULT_PASSWORD,
          }),
        });
      } catch {
        // Password was never changed to temporaryPassword; nothing to restore
      } finally {
        invalidateSessionCache(ROBERTO_EMAIL, temporaryPassword);
        invalidateSessionCache(ROBERTO_EMAIL, DEFAULT_PASSWORD);
        roberto = await signInViaApi(ROBERTO_EMAIL, DEFAULT_PASSWORD, { forceFresh: true });
      }
    }
  });

  test('encerra a sessão pelo menu da conta e bloqueia acesso a rotas protegidas', async ({
    page,
  }) => {
    await applySession(page, roberto);
    await page.goto('/turmas');
    await expect(page).toHaveURL(/\/turmas/);

    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sair da conta' }).click();

    await expect(page).toHaveURL(/\/entrar/, { timeout: 10_000 });
    const session = await page.evaluate(() => localStorage.getItem('pbl360.session'));
    expect(session).toBeNull();

    await page.goto('/minha-conta');
    await expect(page).toHaveURL(/\/entrar/);
  });
});
