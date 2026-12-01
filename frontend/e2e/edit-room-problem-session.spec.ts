import { expect, test } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

test.describe('E2E Full-Stack: edição de turma, problema e sessão', () => {
  let carlos: AuthSession;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
  });

  test('edita turma, problema e sessão com persistência real no PostgreSQL', async ({ page }) => {
    const suffix = Date.now().toString().slice(-4);
    const room = await apiRequest<{ id: string }>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `Engenharia Edit ${suffix} - TP01`,
        codigoDisciplina: 'EXA801',
        semestre: '2026.2',
      }),
    });

    try {
      const problem = await apiRequest<{ id: string }>(
        carlos.token,
        `/salas/${room.id}/problemas`,
        {
          method: 'POST',
          body: JSON.stringify({ titulo: `Problema Original ${suffix}` }),
        },
      );
      await apiRequest<{ id: string }>(
        carlos.token,
        `/salas/${room.id}/problemas/${problem.id}/sessoes`,
        {
          method: 'POST',
          body: JSON.stringify({
            titulo: `Sessão Original ${suffix}`,
            descricao: 'Descrição inicial',
            data: '10-12-2026',
          }),
        },
      );

      await applySession(page, carlos);

      // 1. Editar turma
      await page.goto(`/turmas/${room.id}/editar`);
      await expect(page.getByLabel('Código da Disciplina')).toBeDisabled();
      await expect(page.getByRole('textbox', { name: 'Código de Acesso' })).not.toHaveValue('');

      await page.getByLabel('Turma').fill('TP99');
      await page.getByLabel('Semestre').fill('2027.1');
      await page.getByRole('button', { name: 'Salvar alterações' }).click();

      await expect(page).toHaveURL(/\/turmas\/gerenciar/, { timeout: 10_000 });
      await expect(page.getByText('Turma atualizada com sucesso!')).toBeVisible();
      await page.reload();
      await expect(page.getByText(`Engenharia Edit ${suffix} - TP99`)).toBeVisible({
        timeout: 10_000,
      });

      // 2. Editar problema
      await page.goto(`/turmas/${room.id}/problemas/gerenciar`);
      await page.getByRole('button', { name: `Editar Problema Original ${suffix}` }).click();
      const problemDialog = page.getByRole('dialog');
      await expect(problemDialog.getByRole('heading', { name: 'Editar Problema' })).toBeVisible();
      await problemDialog.getByLabel('Título do Problema').fill(`Problema Revisado ${suffix}`);
      await problemDialog.getByRole('button', { name: 'Salvar alterações' }).click();

      await expect(problemDialog).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole('heading', { name: `Problema Revisado ${suffix}` })).toBeVisible({
        timeout: 10_000,
      });

      // 3. Editar sessão
      await page.goto(`/turmas/${room.id}/problemas/${problem.id}/sessoes/gerenciar`);
      await page.getByRole('button', { name: `Editar Sessão Original ${suffix}` }).click();
      const sessionDialog = page.getByRole('dialog');
      await expect(sessionDialog.getByRole('heading', { name: 'Editar Sessão' })).toBeVisible();
      await sessionDialog.getByLabel('Título da Sessão').fill(`Sessão Atualizada ${suffix}`);
      await sessionDialog.getByLabel('Descrição da Sessão').fill('Descrição atualizada via E2E');
      await sessionDialog.getByLabel('Data da Sessão').fill('15/12/2026');
      await sessionDialog.getByRole('button', { name: 'Salvar alterações' }).click();

      await expect(sessionDialog).toHaveCount(0);
      await expect(page.getByText('Sessão atualizada com sucesso!')).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { name: `Sessão Atualizada ${suffix}` })).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' }).catch(
        () => undefined,
      );
    }
  });
});
