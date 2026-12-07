import { expect, test } from '@playwright/test';
import { skipIfBackendUnavailable } from './helpers/fullstack';

test.describe('E2E Full-Stack: cadastro, verificação de conta e recuperação de senha', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('cadastra professor real na API, valida código incorreto real e conclui verificação do código dinâmico', async ({
    page,
  }) => {
    // Nota: o cadastro real persiste um usuário não verificado (e2e.reg.<ts>@uefs.br) no banco de testes,
    // pois não existe endpoint público de exclusão de conta; pode ser limpo periodicamente no ambiente local.
    const email = `e2e.reg.${Date.now()}@uefs.br`;
    let mockValidCode = false;

    // Mantém chamada real para código errado e mocka apenas a confirmação do código dinâmico enviado por e-mail.
    await page.route('**/api/autenticacao/verificar-codigo', async (route) => {
      if (!mockValidCode) {
        await route.continue();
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

    await page.getByRole('button', { name: 'Termos de Uso e Política de Privacidade' }).click();
    const termsModal = page.getByRole('dialog');
    await expect(termsModal).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(termsModal).toHaveCount(0);

    await page.getByLabel('Nome completo').fill('Professor Cadastro E2E');
    await page.getByLabel('Email Institucional').fill(email);
    await page.getByPlaceholder('Crie uma senha').fill('SenhaForte123');
    await page.getByPlaceholder('Repita a senha').fill('SenhaForte123');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page).toHaveURL(/\/cadastro\/verificar/, { timeout: 10_000 });
    await expect(
      page.getByText(`Informe o código de 6 dígitos enviado para ${email}.`),
    ).toBeVisible();

    await page.getByLabel('Código').fill('000000');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 10_000 });

    mockValidCode = true;
    await page.getByLabel('Código').fill('123456');
    await page.getByRole('button', { name: 'Confirmar' }).click();

    await expect(page).toHaveURL(/\/cadastro\/concluido/, { timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'Cadastro concluído!' })).toBeVisible();

    await page.getByRole('button', { name: 'Ir para o login' }).click();
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('solicita recuperação de senha real na API e conclui redefinição com código dinâmico mockado', async ({
    page,
  }) => {
    let resetPayload: { token: string; novaSenha: string } | null = null;

    // Código de recuperação é dinâmico (enviado por e-mail); mocka apenas validação do código e redefinição para não alterar a senha do usuário seed.
    await page.route('**/api/autenticacao/recuperacao-senha/validar-codigo', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'reset-token-e2e' }),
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

    // Usa conta dedicada para não consumir o bucket STRICT_AUTH_LIMIT nem gerar tokens de recuperação para carlos@uefs.br.
    await page.goto('/recuperar-senha');
    await page.getByLabel('Email Institucional').fill(`e2e.reset.${Date.now()}@uefs.br`);
    await page.getByRole('button', { name: 'Enviar' }).click();

    await expect(page).toHaveURL(/\/recuperar-senha\/codigo/, { timeout: 10_000 });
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
    expect(resetPayload).toEqual({ token: 'reset-token-e2e', novaSenha: 'NovaSenha123' });

    await page.getByRole('button', { name: 'Voltar para o login' }).click();
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('bloqueia cadastro de aluno quando o e-mail não corresponde à matrícula e limpa o erro ao corrigir', async ({
    page,
  }) => {
    await page.goto('/cadastro?perfil=aluno');

    await page.getByLabel('Nome completo').fill('Aluno Divergente E2E');
    await page.getByLabel('Email Institucional').fill('20249999@discente.uefs.br');
    await page.getByLabel('Matrícula').fill('20240001');
    await page.getByPlaceholder('Crie uma senha').fill('SenhaForte123');
    await page.getByPlaceholder('Repita a senha').fill('SenhaForte123');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(
      page.getByText(
        'O e-mail do aluno deve corresponder à matrícula informada (<matrícula>@discente.uefs.br).',
      ),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/cadastro\?perfil=aluno/);

    await page.getByLabel('Matrícula').fill('20249999');
    await expect(
      page.getByText(
        'O e-mail do aluno deve corresponder à matrícula informada (<matrícula>@discente.uefs.br).',
      ),
    ).toHaveCount(0);
  });

  test('redireciona acesso direto às etapas protegidas de verificação e redefinição sem state', async ({
    page,
  }) => {
    await page.goto('/cadastro/verificar');
    await expect(page).toHaveURL(/\/cadastro$/);

    await page.goto('/recuperar-senha/codigo');
    await expect(page).toHaveURL(/\/recuperar-senha$/);

    await page.goto('/recuperar-senha/nova-senha');
    await expect(page).toHaveURL(/\/recuperar-senha$/);
  });
});
