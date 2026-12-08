import { test, expect, type Page } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

const DEFAULT_PREFERENCES = { tema: 'CLARO', cor: '#000077', coresFavoritas: [] } as const;

async function readDomTheme(page: Page) {
  return page.evaluate(() => ({
    dataTheme: document.documentElement.dataset.theme,
    hasDarkClass: document.documentElement.classList.contains('dark'),
    brandPrimary: document.documentElement.style.getPropertyValue('--color-brand-primary').trim(),
    brandAccent: document.documentElement.style.getPropertyValue('--color-brand-accent').trim(),
    metaThemeColor:
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content ?? '',
  }));
}

let teacherSession: AuthSession;
let studentSession: AuthSession;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await skipIfBackendUnavailable();
  teacherSession = await signInViaApi('carlos@uefs.br');
  studentSession = await signInViaApi('20240001@discente.uefs.br');
});

async function resetPreferences(token: string) {
  await apiRequest(token, '/usuarios/minhas-preferencias', {
    method: 'PUT',
    body: JSON.stringify(DEFAULT_PREFERENCES),
  });
}

test.beforeEach(async () => {
  await resetPreferences(teacherSession.token);
  await resetPreferences(studentSession.token);
});

test.afterAll(async () => {
  if (teacherSession) await resetPreferences(teacherSession.token);
  if (studentSession) await resetPreferences(studentSession.token);
});

for (const viewport of [
  { name: 'Desktop', width: 1280, height: 800 },
  { name: 'Mobile', width: 390, height: 844 },
]) {
  test.describe(`Theme and color preferences (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('applies dark mode and system color globally across screens, modals, and forms', async ({
      page,
    }) => {
      await applySession(page, teacherSession);
      await page.goto('/turmas');

      await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
      await page.getByRole('button', { name: 'Personalização' }).click();
      await page.getByRole('radio', { name: 'Escuro', exact: true }).click();
      await page.getByLabel('Código hexadecimal da cor').fill('#0F766E');

      await expect
        .poll(() => readDomTheme(page))
        .toMatchObject({
          dataTheme: 'dark',
          hasDarkClass: true,
          brandPrimary: '#0F766E',
          metaThemeColor: '#0F766E',
        });

      await page.getByRole('button', { name: 'Fechar personalização' }).click();

      // Open modal inside drawer and confirm theme remains applied
      await page.getByRole('button', { name: 'Informações adicionais' }).click();
      await expect(page.getByRole('heading', { name: 'Informações adicionais' })).toBeVisible();
      await page.getByRole('button', { name: 'Fechar informações adicionais' }).click();
      await page.getByRole('button', { name: 'Fechar menu' }).click();

      // Navigate to seed room problems
      await page
        .getByRole('heading', { level: 3, name: 'Engenharia de Software - Turma A' })
        .click();
      await expect(page).toHaveURL(/\/turmas\/[^/]+\/problemas/);
      await expect(
        page.getByRole('heading', { level: 3, name: /Problema 1 - Prontuário Eletrônico/i }),
      ).toBeVisible();
      await expect
        .poll(() => readDomTheme(page))
        .toMatchObject({
          dataTheme: 'dark',
          brandPrimary: '#0F766E',
        });

      // Navigate to formulas
      await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('link', { name: 'Minhas Fórmulas' }).click();
      await expect(page).toHaveURL(/\/minhas-formulas/);
      await expect(page.getByRole('heading', { level: 1, name: 'Minhas Fórmulas' })).toBeVisible();
      await expect
        .poll(() => readDomTheme(page))
        .toMatchObject({
          dataTheme: 'dark',
          brandPrimary: '#0F766E',
        });

      // Navigate to profile form
      await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByRole('link', { name: 'Meu Perfil' }).click();
      await expect(page).toHaveURL(/\/minha-conta/);
      await expect(page.getByRole('heading', { name: 'Dados da Conta' })).toBeVisible();
      await expect
        .poll(() => readDomTheme(page))
        .toMatchObject({
          dataTheme: 'dark',
          brandPrimary: '#0F766E',
        });
    });
  });
}

test.describe('Theme and color persistence, error handling, isolation, and keyboard', () => {
  test('persists preferences across page reload, fresh login, and restores default color', async ({
    page,
  }) => {
    await applySession(page, teacherSession);
    await page.goto('/turmas');
    await expect(page).toHaveURL(/\/turmas/);

    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();

    const saveDarkAndColor = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('#4C1D95') === true,
    );
    await page.getByRole('radio', { name: 'Escuro', exact: true }).click();
    await page.getByLabel('Código hexadecimal da cor').fill('#4C1D95');
    await saveDarkAndColor;

    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'dark',
        brandPrimary: '#4C1D95',
      });

    // Reload confirms real PostgreSQL persistence
    await page.reload();
    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'dark',
        brandPrimary: '#4C1D95',
      });

    // Restore default color
    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();
    const restoreBtn = page.getByRole('button', { name: 'Restaurar cor padrão' });
    await expect(restoreBtn).toBeEnabled();
    const saveRestore = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('#000077') === true,
    );
    await restoreBtn.click();
    await saveRestore;

    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'dark',
        brandPrimary: '#000077',
      });
    await expect(restoreBtn).toBeDisabled();
    await page.getByRole('button', { name: 'Fechar personalização' }).click();

    // Logout resets DOM to light + #000077; re-login restores saved dark + #000077 from real API
    await page.getByRole('button', { name: 'Sair da conta' }).click();
    await expect(page).toHaveURL(/\/entrar/);
    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'light',
        hasDarkClass: false,
        brandPrimary: '#000077',
      });

    await page.getByLabel('Email Institucional').fill('carlos@uefs.br');
    await page.getByPlaceholder('Informe sua senha').fill('senha-secreta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/turmas/);
    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'dark',
        brandPrimary: '#000077',
      });
  });

  test('reverts to previous confirmed preferences and shows alert when PUT fails', async ({
    page,
  }) => {
    await apiRequest(teacherSession.token, '/usuarios/minhas-preferencias', {
      method: 'PUT',
      body: JSON.stringify({ tema: 'CLARO', cor: '#166534' }),
    });

    await applySession(page, teacherSession);
    await page.goto('/turmas');

    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'light',
        brandPrimary: '#166534',
      });

    // Force a 500 server error ONLY on the next PUT to verify rollback behavior
    await page.route('**/api/usuarios/minhas-preferencias', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 500,
            message: 'Erro interno ao salvar preferências.',
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();
    await page.getByRole('radio', { name: 'Escuro', exact: true }).click();

    await expect(page.getByRole('alert')).toContainText(
      'Não foi possível salvar suas preferências.',
    );
    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'light',
        hasDarkClass: false,
        brandPrimary: '#166534',
      });
    await expect(page.getByRole('radio', { name: 'Claro', exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('isolates preferences completely between Account A (professor) and Account B (student)', async ({
    page,
  }) => {
    await applySession(page, teacherSession);
    await page.goto('/turmas');

    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();
    const saveAccountA = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('#9333EA') === true,
    );
    await page.getByRole('radio', { name: 'Escuro', exact: true }).click();
    await page.getByLabel('Código hexadecimal da cor').fill('#9333EA');
    await saveAccountA;
    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'dark',
        brandPrimary: '#9333EA',
      });
    await page.getByRole('button', { name: 'Fechar personalização' }).click();

    // Logout Account A
    await page.getByRole('button', { name: 'Sair da conta' }).click();
    await expect(page).toHaveURL(/\/entrar/);
    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'light',
        brandPrimary: '#000077',
      });

    // Login Account B (student) — must keep its own default Light + #000077
    await page.getByLabel('Email Institucional').fill('20240001@discente.uefs.br');
    await page.getByPlaceholder('Informe sua senha').fill('senha-secreta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/turmas/);

    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'light',
        hasDarkClass: false,
        brandPrimary: '#000077',
      });
  });

  test('operates theme and color controls completely via keyboard', async ({ page }) => {
    await applySession(page, teacherSession);
    await page.goto('/turmas');

    const menuButton = page.getByRole('button', { name: 'Abrir menu da conta' });
    await menuButton.focus();
    await page.keyboard.press('Enter');

    const appearanceButton = page.getByRole('button', { name: 'Personalização' });
    await appearanceButton.focus();
    await page.keyboard.press('Enter');

    const lightRadio = page.getByRole('radio', { name: 'Claro', exact: true });
    const darkRadio = page.getByRole('radio', { name: 'Escuro', exact: true });
    await lightRadio.focus();
    await page.keyboard.press('ArrowRight');
    await expect(darkRadio).toBeFocused();
    await page.keyboard.press('Enter');

    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'dark',
      });

    const hexInput = page.getByLabel('Código hexadecimal da cor');
    await hexInput.focus();
    await hexInput.fill('#B91C1C');

    await expect
      .poll(() => readDomTheme(page))
      .toMatchObject({
        dataTheme: 'dark',
        brandPrimary: '#B91C1C',
      });
  });

  test('favorites preset and custom colors, applies, removes, persists across reload/re-login, and isolates accounts', async ({
    page,
  }) => {
    await applySession(page, teacherSession);
    await page.goto('/turmas');

    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();

    await expect(page.getByText(/nenhuma cor favorita salva/i)).toBeVisible();

    // Select preset Verde Petróleo (#0F766E) and favorite it
    const savePresetColor = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('#0F766E') === true,
    );
    await page.getByRole('radio', { name: 'Verde Petróleo' }).click();
    await savePresetColor;

    const saveFirstFavorite = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('coresFavoritas') === true,
    );
    const presetFavoriteBtn = page.getByRole('button', { name: 'Favoritar cor Verde Petróleo' });
    await expect(presetFavoriteBtn).toHaveAttribute('aria-pressed', 'false');
    await presetFavoriteBtn.click();
    await saveFirstFavorite;
    await expect(presetFavoriteBtn).toHaveAttribute('aria-pressed', 'true');

    // Enter custom color #1E88E5 and favorite it
    const saveCustomColor = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('#1E88E5') === true,
    );
    await page.getByLabel('Código hexadecimal da cor').fill('#1E88E5');
    await saveCustomColor;

    const saveSecondFavorite = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('coresFavoritas') === true,
    );
    const customFavoriteBtn = page.getByRole('button', { name: 'Favoritar cor #1E88E5' });
    await expect(customFavoriteBtn).toHaveAttribute('aria-pressed', 'false');
    await customFavoriteBtn.click();
    await saveSecondFavorite;
    await expect(customFavoriteBtn).toHaveAttribute('aria-pressed', 'true');

    const favoritesGroup = page.getByRole('radiogroup', { name: 'Cores favoritas' });
    await expect(favoritesGroup.getByRole('radio')).toHaveCount(2);
    await expect(page.getByText('2/10')).toBeVisible();

    // Apply previously favorited preset color (#0F766E) directly from Cores favoritas
    const applyFromFavorite = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('#0F766E') === true,
    );
    await favoritesGroup
      .getByRole('radio', { name: 'Aplicar cor favorita Verde Petróleo' })
      .click();
    await applyFromFavorite;

    await expect.poll(() => readDomTheme(page)).toMatchObject({ brandPrimary: '#0F766E' });

    // Remove #1E88E5 from favorites without changing active color (#0F766E)
    const removeFavorite = page.waitForResponse(
      (res) =>
        res.url().includes('/api/usuarios/minhas-preferencias') &&
        res.request().method() === 'PUT' &&
        res.ok() &&
        res.request().postData()?.includes('coresFavoritas') === true,
    );
    await page.getByRole('button', { name: 'Remover #1E88E5 das cores favoritas' }).click();
    await removeFavorite;

    await expect(favoritesGroup.getByRole('radio')).toHaveCount(1);
    await expect(page.getByText('1/10')).toBeVisible();
    await expect.poll(() => readDomTheme(page)).toMatchObject({ brandPrimary: '#0F766E' });

    // Confirm persistence across page.reload()
    await page.reload();
    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();
    await expect(
      page.getByRole('radiogroup', { name: 'Cores favoritas' }).getByRole('radio'),
    ).toHaveCount(1);
    await expect(
      page.getByRole('radio', { name: 'Aplicar cor favorita Verde Petróleo' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Fechar personalização' }).click();

    // Logout and login as Account B (student) — favorites must not leak across accounts
    await page.getByRole('button', { name: 'Sair da conta' }).click();
    await expect(page).toHaveURL(/\/entrar/);

    await page.getByLabel('Email Institucional').fill('20240001@discente.uefs.br');
    await page.getByPlaceholder('Informe sua senha').fill('senha-secreta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/turmas/);

    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();
    await expect(page.getByText(/nenhuma cor favorita salva/i)).toBeVisible();
    await expect(page.getByText('0/10')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar personalização' }).click();

    // Logout Account B and re-login as Account A — Account A's favorite is restored from real API
    await page.getByRole('button', { name: 'Sair da conta' }).click();
    await expect(page).toHaveURL(/\/entrar/);

    await page.getByLabel('Email Institucional').fill('carlos@uefs.br');
    await page.getByPlaceholder('Informe sua senha').fill('senha-secreta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/turmas/);

    await page.getByRole('button', { name: 'Abrir menu da conta' }).click();
    await page.getByRole('button', { name: 'Personalização' }).click();
    await expect(
      page.getByRole('radio', { name: 'Aplicar cor favorita Verde Petróleo' }),
    ).toBeVisible();
    await expect(page.getByText('1/10')).toBeVisible();
  });
});
