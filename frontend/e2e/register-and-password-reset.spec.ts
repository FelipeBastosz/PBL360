import { expect, test } from '@playwright/test';

const TERM_V12 = {
  versao: '1.2',
  titulo: 'Termos de Uso e Política de Privacidade',
  texto: 'Termo vigente 1.2 para cadastro no PBL360.',
};

const TERM_V13 = {
  versao: '1.3',
  titulo: 'Termos de Uso e Política de Privacidade',
  texto: 'Termo atualizado 1.3 para cadastro no PBL360.',
};

test.describe('Registration & Account Verification Flow', () => {
  test('registers a new professor, verifies 6-digit code, and reaches completion screen', async ({
    page,
  }) => {
    let verifyAttempts = 0;

    await page.route('**/api/termos-compromisso/vigente', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(TERM_V12),
      }),
    );

    await page.route('**/api/autenticacao/registro', (route) =>
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          usuarioId: 'user-new-1',
          usuario: {
            id: 'user-new-1',
            nome: 'Novo Professor',
            email: 'novo.tutor@uefs.br',
            tipo: 'PROFESSOR',
            ativo: false,
          },
        }),
      }),
    );

    await page.route('**/api/autenticacao/verificar-codigo', async (route) => {
      verifyAttempts += 1;
      const body = route.request().postDataJSON() as { codigo: string };
      if (body.codigo !== '123456') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 400, message: 'Código inválido ou expirado.' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ verificado: true }),
      });
    });

    await page.goto('/perfil');
    await page.getByRole('link', { name: /Professor/i }).click();
    await expect(page).toHaveURL(/\/cadastro\?perfil=professor/);

    await page.getByLabel('Nome completo').fill('Novo Professor');
    await page.getByLabel('Email Institucional').fill('novo.tutor@uefs.br');
    await page.getByPlaceholder('Crie uma senha').fill('SenhaForte123');
    await page.getByPlaceholder('Repita a senha').fill('SenhaForte123');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page).toHaveURL(/\/cadastro\/verificar/);
    await expect(
      page.getByText('Informe o código de 6 dígitos enviado para novo.tutor@uefs.br.'),
    ).toBeVisible();

    await page.getByLabel('Código').fill('000000');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByRole('alert')).toContainText('Código inválido ou expirado.');

    await page.getByLabel('Código').fill('123456');
    await page.getByRole('button', { name: 'Confirmar' }).click();

    await expect(page).toHaveURL(/\/cadastro\/concluido/);
    await expect(page.getByRole('heading', { name: 'Cadastro concluído!' })).toBeVisible();
    expect(verifyAttempts).toBe(2);

    await page.getByRole('button', { name: 'Ir para o login' }).click();
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('validates required fields, opens legal modal, and handles 409 updated terms conflict', async ({
    page,
  }) => {
    let termUpdated = false;
    let registerCalls = 0;

    await page.route('**/api/termos-compromisso/vigente', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(termUpdated ? TERM_V13 : TERM_V12),
      }),
    );

    await page.route('**/api/autenticacao/registro', async (route) => {
      registerCalls += 1;
      if (registerCalls === 1) {
        termUpdated = true;
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 409, message: 'Versão do termo desatualizada.' }),
        });
        return;
      }
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          usuarioId: 'user-new-2',
          usuario: {
            id: 'user-new-2',
            nome: 'Maria Tutora',
            email: 'maria.nova@uefs.br',
            tipo: 'PROFESSOR',
            ativo: false,
          },
        }),
      });
    });

    await page.goto('/cadastro?perfil=professor');

    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByText('Aviso:')).toBeVisible();

    await page.getByRole('button', { name: 'Termos de Uso e Política de Privacidade' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByText(TERM_V12.texto)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);

    await page.getByLabel('Nome completo').fill('Maria Tutora');
    await page.getByLabel('Email Institucional').fill('maria.nova@uefs.br');
    await page.getByPlaceholder('Crie uma senha').fill('SenhaForte123');
    await page.getByPlaceholder('Repita a senha').fill('SenhaForte123');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page.getByRole('alert')).toContainText(
      'Os Termos de Uso e Política de Privacidade foram atualizados.',
    );
    await expect(page.getByRole('checkbox')).not.toBeChecked();

    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page).toHaveURL(/\/cadastro\/verificar/);
    expect(registerCalls).toBe(2);
  });
});

test.describe('Password Reset Flow', () => {
  test('completes forgot password, code validation, new password submission, and redirects to login', async ({
    page,
  }) => {
    let resetPayload: { token: string; novaSenha: string } | null = null;

    await page.route('**/api/autenticacao/recuperacao-senha', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'Código enviado.' }),
      }),
    );

    await page.route('**/api/autenticacao/recuperacao-senha/validar-codigo', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'reset-token-abc' }),
      }),
    );

    await page.route('**/api/autenticacao/redefinir-senha', async (route) => {
      resetPayload = route.request().postDataJSON() as { token: string; novaSenha: string };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'Senha alterada.' }),
      });
    });

    await page.goto('/recuperar-senha');
    await page.getByLabel('Email Institucional').fill('carlos@uefs.br');
    await page.getByRole('button', { name: 'Enviar' }).click();

    await expect(page).toHaveURL(/\/recuperar-senha\/codigo/);
    await page.getByLabel('Código').fill('654321');
    await page.getByRole('button', { name: 'Confirmar' }).click();

    await expect(page).toHaveURL(/\/recuperar-senha\/nova-senha/);
    await page.getByPlaceholder('Informe sua nova senha').fill('NovaSenha123');
    await page.getByPlaceholder('Repita sua nova senha').fill('OutraSenha123');
    await page.getByRole('button', { name: 'Redefinir senha' }).click();
    await expect(page).toHaveURL(/\/recuperar-senha\/nova-senha/);

    await page.getByPlaceholder('Repita sua nova senha').fill('NovaSenha123');
    await page.getByRole('button', { name: 'Redefinir senha' }).click();

    await expect(page).toHaveURL(/\/recuperar-senha\/concluido/);
    await expect(page.getByRole('heading', { name: 'Senha alterada com sucesso!' })).toBeVisible();
    expect(resetPayload).toEqual({ token: 'reset-token-abc', novaSenha: 'NovaSenha123' });

    await page.getByRole('button', { name: 'Voltar para o login' }).click();
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('redirects direct access to guarded verification and reset steps without state', async ({
    page,
  }) => {
    await page.route('**/api/termos-compromisso/vigente', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(TERM_V12),
      }),
    );

    await page.goto('/cadastro/verificar');
    await expect(page).toHaveURL(/\/cadastro$/);

    await page.goto('/recuperar-senha/codigo');
    await expect(page).toHaveURL(/\/recuperar-senha$/);

    await page.goto('/recuperar-senha/nova-senha');
    await expect(page).toHaveURL(/\/recuperar-senha$/);
  });
});
