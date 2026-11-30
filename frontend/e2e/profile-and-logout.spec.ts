import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedShell } from './helpers/terms';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2d8AAAAASUVORK5CYII=',
  'base64',
);

const TUTOR_SESSION = {
  token: 'mock-jwt-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-1',
    nome: 'Carlos Silva',
    email: 'carlos@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
    possuiFoto: false,
  },
};

const STUDENT_SESSION = {
  token: 'mock-student-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'student-1',
    nome: 'Ana Souza',
    email: '20240001@discente.uefs.br',
    tipo: 'ALUNO',
    matricula: '20240001',
    ativo: true,
    possuiFoto: true,
  },
};

async function setupUser(page: Page, session: typeof TUTOR_SESSION | typeof STUDENT_SESSION) {
  await page.addInitScript((s) => {
    if (!sessionStorage.getItem('__e2e_session_seeded')) {
      localStorage.setItem('pbl360.session', JSON.stringify(s));
      sessionStorage.setItem('__e2e_session_seeded', '1');
    }
  }, session);
  await mockAuthenticatedShell(page);
}

test.describe('Profile Management & Logout Flow', () => {
  test('edits display name and updates profile state on /minha-conta', async ({ page }) => {
    await setupUser(page, TUTOR_SESSION);
    let currentName = 'Carlos Silva';

    await page.route('**/api/usuarios/meu-perfil', async (route) => {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON() as { nome: string };
        currentName = body.nome;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'tutor-1',
          nome: currentName,
          email: 'carlos@uefs.br',
          tipo: 'PROFESSOR',
          matricula: null,
          possuiFoto: false,
          ativo: true,
        }),
      });
    });

    await page.goto('/minha-conta');

    await expect(page.getByText('carlos@uefs.br')).toBeVisible();
    await page.getByRole('button', { name: 'Editar nome completo' }).click();
    await page.getByLabel('Editar nome completo').fill('Carlos Eduardo Silva');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page.getByText('Nome atualizado com sucesso.')).toBeVisible();
    await expect(page.getByText('Carlos Eduardo Silva')).toBeVisible();
  });

  test('uploads and removes profile photo for tutor, and hides removal for student', async ({
    page,
  }) => {
    await setupUser(page, TUTOR_SESSION);
    let hasPhoto = false;
    let uploaded = false;
    let deleted = false;

    await page.route('**/api/usuarios/meu-perfil', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'tutor-1',
          nome: 'Carlos Silva',
          email: 'carlos@uefs.br',
          tipo: 'PROFESSOR',
          matricula: null,
          possuiFoto: hasPhoto,
          ativo: true,
        }),
      }),
    );

    await page.route('**/api/usuarios/minha-foto', (route) => {
      if (route.request().method() === 'PUT') {
        uploaded = true;
        hasPhoto = true;
        return route.fulfill({ status: 204 });
      }
      deleted = true;
      hasPhoto = false;
      return route.fulfill({ status: 204 });
    });

    await page.route('**/api/usuarios/tutor-1/foto', (route) =>
      hasPhoto
        ? route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG })
        : route.fulfill({ status: 404 }),
    );

    await page.goto('/minha-conta');

    await page.getByTestId('photo-input').setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: TINY_PNG,
    });

    const removeButton = page.getByRole('button', { name: 'Remover foto' });
    await expect(removeButton).toBeVisible();
    expect(uploaded).toBe(true);
    await removeButton.click();

    await expect(removeButton).toHaveCount(0);
    expect(deleted).toBe(true);
  });

  test('hides photo removal for students and displays student registration number', async ({
    page,
  }) => {
    await setupUser(page, STUDENT_SESSION);

    await page.route('**/api/usuarios/meu-perfil', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'student-1',
          nome: 'Ana Souza',
          email: '20240001@discente.uefs.br',
          tipo: 'ALUNO',
          matricula: '20240001',
          possuiFoto: true,
          ativo: true,
        }),
      }),
    );

    await page.route('**/api/usuarios/student-1/foto', (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG }),
    );

    await page.goto('/minha-conta');

    await expect(page.getByText('20240001', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remover foto' })).toHaveCount(0);
  });

  test('handles wrong current password error and succeeds changing password', async ({ page }) => {
    await setupUser(page, TUTOR_SESSION);
    let attempts = 0;

    await page.route('**/api/usuarios/meu-perfil', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'tutor-1',
          nome: 'Carlos Silva',
          email: 'carlos@uefs.br',
          tipo: 'PROFESSOR',
          matricula: null,
          possuiFoto: false,
          ativo: true,
        }),
      }),
    );

    await page.route('**/api/usuarios/minha-senha', (route) => {
      attempts += 1;
      if (attempts === 1) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 400, message: 'Senha atual incorreta.' }),
        });
      }
      return route.fulfill({ status: 204 });
    });

    await page.goto('/minha-conta');
    await page.getByRole('button', { name: 'Alterar senha' }).click();

    await page.getByPlaceholder('Digite sua senha atual').fill('SenhaErrada1');
    await page.getByPlaceholder('Digite sua nova senha').fill('NovaSenha123');
    await page.getByPlaceholder('Repita a nova senha').fill('NovaSenha123');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();

    await expect(page.getByRole('alert')).toContainText('Senha atual incorreta.');

    await page.getByPlaceholder('Digite sua senha atual').fill('SenhaAtual123');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();

    await expect(page.getByText('Senha alterada com sucesso.')).toBeVisible();
    expect(attempts).toBe(2);
  });

  test('logs out from account menu, clears session, and blocks protected routes', async ({
    page,
  }) => {
    await setupUser(page, TUTOR_SESSION);
    await page.route('**/api/salas', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );

    await page.goto('/turmas');
    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sair da conta' }).click();

    await expect(page).toHaveURL(/\/entrar/);
    const session = await page.evaluate(() => localStorage.getItem('pbl360.session'));
    expect(session).toBeNull();

    await page.goto('/minha-conta');
    await expect(page).toHaveURL(/\/entrar/);
  });
});
