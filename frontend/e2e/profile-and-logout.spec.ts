import { expect, test, type Page } from '@playwright/test';
import { loginAsStudent, skipIfBackendUnavailable } from './helpers/fullstack';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2d8AAAAASUVORK5CYII=',
  'base64',
);

const ROBERTO_EMAIL = 'roberto@uefs.br';
const DEFAULT_PASSWORD = 'senha-secreta';
const ROBERTO_ORIGINAL_NAME = 'Roberto Almeida';

async function loginWithCredentials(page: Page, email: string, password: string) {
  await page.goto('/entrar');
  await page.getByLabel('Email Institucional').fill(email);
  await page.getByPlaceholder('Informe sua senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/turmas/, { timeout: 10_000 });
}

test.describe('E2E Full-Stack: minha conta, foto, senha e logout', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('edita o nome completo com persistência no banco e restaura o original', async ({
    page,
  }) => {
    await loginWithCredentials(page, ROBERTO_EMAIL, DEFAULT_PASSWORD);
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
      await page.evaluate(async (originalName) => {
        const stored = localStorage.getItem('pbl360.session');
        const token = stored ? (JSON.parse(stored) as { token?: string }).token : undefined;
        if (!token) return;
        await fetch('/api/usuarios/meu-perfil', {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ nome: originalName }),
        });
      }, ROBERTO_ORIGINAL_NAME);
    }
  });

  test('envia foto de perfil, confirma persistência após reload e remove a foto', async ({
    page,
  }) => {
    await loginWithCredentials(page, ROBERTO_EMAIL, DEFAULT_PASSWORD);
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
  });

  test('exibe matrícula do aluno e não permite remover foto de aluno', async ({ page }) => {
    await loginAsStudent(page);
    await page.goto('/minha-conta');

    await expect(page.getByText('20240001', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Remover foto' })).toHaveCount(0);
  });

  test('rejeita senha atual incorreta, altera senha de verdade e restaura a senha padrão', async ({
    page,
  }) => {
    await loginWithCredentials(page, ROBERTO_EMAIL, DEFAULT_PASSWORD);
    const temporaryPassword = 'nova-senha-e2e-123';
    let passwordChanged = false;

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
      passwordChanged = true;
    } finally {
      if (passwordChanged) {
        await page.evaluate(
          async ({ email, currentPassword, nextPassword }) => {
            const loginRes = await fetch('/api/autenticacao/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, senha: currentPassword }),
            });
            if (!loginRes.ok) return;
            const { token } = (await loginRes.json()) as { token?: string };
            if (!token) return;
            await fetch('/api/usuarios/minha-senha', {
              method: 'PATCH',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ senhaAtual: currentPassword, novaSenha: nextPassword }),
            });
          },
          {
            email: ROBERTO_EMAIL,
            currentPassword: temporaryPassword,
            nextPassword: DEFAULT_PASSWORD,
          },
        );
      }
    }
  });

  test('encerra a sessão pelo menu da conta e bloqueia acesso a rotas protegidas', async ({
    page,
  }) => {
    await loginWithCredentials(page, ROBERTO_EMAIL, DEFAULT_PASSWORD);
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
