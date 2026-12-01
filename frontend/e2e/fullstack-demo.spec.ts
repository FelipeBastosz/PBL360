import { test, expect } from '@playwright/test';

/**
 * Teste E2E Full-Stack Completo do PBL360
 *
 * FLUXO COMPLETO REAL (Sem mocks - Navegador -> NestJS -> PostgreSQL):
 * 1. Autenticação real com usuário do seed (carlos@uefs.br / senha-secreta)
 * 2. Listagem de turmas do banco de dados PostgreSQL
 * 3. Acesso à turma 'Engenharia de Software - Turma A'
 * 4. Criação de um NOVO PROBLEMA via formulário e persistência no banco (POST /api/salas/:id/problemas)
 * 5. Acesso ao novo problema criado
 * 6. Criação de uma NOVA SESSÃO via modal e persistência no banco (POST /api/salas/:id/problemas/:id/sessoes)
 * 7. Validação visual em tela dos dados recém-gravados no banco PostgreSQL!
 */

test.describe('E2E Full-Stack: Fluxo Contínuo Completo (Login -> Turma -> Criar Problema -> Criar Sessão)', () => {
  test.beforeEach(async () => {
    try {
      const response = await fetch('http://localhost:3000/api/health', { method: 'GET' });
      if (!response.ok && response.status !== 401 && response.status !== 404) {
        test.skip(true, 'Backend não respondeu com sucesso em http://localhost:3000');
      }
    } catch {
      test.skip(
        true,
        'Backend NestJS não está rodando em http://localhost:3000. Inicie com "npm run dev:backend".',
      );
    }
  });

  test('deve executar o fluxo completo de ponta a ponta gerando logs reais no backend', async ({
    page,
  }) => {
    const runId = Date.now().toString().slice(-4);
    const problemTitle = `Problema E2E ${runId}`;
    const sessionTitle = `Sessão Tutorial ${runId}`;

    await page.goto('/entrar');

    const emailInput = page.getByLabel('Email Institucional');
    const senhaInput = page.getByPlaceholder('Informe sua senha');
    const submitBtn = page.getByRole('button', { name: 'Entrar' });

    await expect(emailInput).toBeVisible();
    await emailInput.fill('carlos@uefs.br');
    await senhaInput.fill('senha-secreta');

    await submitBtn.click();

    await expect(page).toHaveURL(/\/turmas/, { timeout: 10000 });

    const roomHeading = page.getByRole('heading', {
      level: 3,
      name: 'Engenharia de Software - Turma A',
    });
    await expect(roomHeading).toBeVisible({ timeout: 10000 });

    await roomHeading.click();
    await expect(page).toHaveURL(/\/turmas\/[a-zA-Z0-9-]+\/problemas/, { timeout: 10000 });

    await expect(
      page.getByRole('heading', { level: 3, name: 'Problema 1 - Prontuário Eletrônico' }),
    ).toBeVisible({ timeout: 10000 });

    const problemFabBtn = page.getByRole('button', { name: 'Ações de problema' });
    await expect(problemFabBtn).toBeVisible();
    await problemFabBtn.click();

    const createProblemOption = page.getByRole('button', { name: 'Criar novo problema' });
    await expect(createProblemOption).toBeVisible();
    await createProblemOption.click();

    const problemModal = page.getByRole('dialog');
    await expect(problemModal).toBeVisible();
    await expect(problemModal.getByRole('heading', { name: 'Criar Problema' })).toBeVisible();

    await page.getByLabel('Título do Problema').fill(problemTitle);

    await problemModal.getByRole('button', { name: 'Criar Problema' }).click();

    await expect(problemModal).not.toBeVisible();
    const newProblemCard = page.getByRole('heading', { level: 3, name: problemTitle });
    await expect(newProblemCard).toBeVisible({ timeout: 10000 });

    await newProblemCard.click();
    await expect(page).toHaveURL(/\/turmas\/[a-zA-Z0-9-]+\/problemas\/[a-zA-Z0-9-]+/, {
      timeout: 10000,
    });

    const sessionFabBtn = page.getByRole('button', { name: 'Ações da sessão' });
    await expect(sessionFabBtn).toBeVisible();
    await sessionFabBtn.click();

    const createSessionOption = page.getByRole('button', { name: 'Criar nova sessão' });
    await expect(createSessionOption).toBeVisible();
    await createSessionOption.click();

    const sessionModal = page.getByRole('dialog');
    await expect(sessionModal).toBeVisible();
    await expect(sessionModal.getByRole('heading', { name: 'Criar Sessão' })).toBeVisible();

    await page.getByLabel('Título da Sessão').fill(sessionTitle);
    await page
      .getByLabel('Descrição da Sessão')
      .fill('Sessão criada no teste E2E Full-Stack ao vivo.');
    await page.getByLabel('Data da Sessão').fill('25/11/2026');

    await sessionModal.getByRole('button', { name: 'Criar sessão' }).click();

    await expect(sessionModal).not.toBeVisible();

    await expect(page.getByRole('heading', { level: 3, name: sessionTitle })).toBeVisible({
      timeout: 10000,
    });

    await expect(page.getByText('25 nov')).toBeVisible();
  });
});
