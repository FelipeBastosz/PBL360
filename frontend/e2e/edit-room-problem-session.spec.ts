import { expect, test, type Page } from '@playwright/test';
import { createIsolatedRoom, loginAsTeacher, skipIfBackendUnavailable } from './helpers/fullstack';

async function apiPost<T>(page: Page, path: string, body: Record<string, unknown>): Promise<T> {
  return page.evaluate(
    async ({ targetPath, payload }) => {
      const stored = localStorage.getItem('pbl360.session');
      const token = (JSON.parse(stored!) as { token: string }).token;
      const res = await fetch(targetPath, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`POST ${targetPath} falhou: HTTP ${res.status}`);
      return (await res.json()) as T;
    },
    { targetPath: path, payload: body },
  );
}

async function deleteRoom(page: Page, roomId: string) {
  await page.evaluate(async (id) => {
    const stored = localStorage.getItem('pbl360.session');
    const token = stored ? (JSON.parse(stored) as { token?: string }).token : undefined;
    if (!token) return;
    await fetch(`/api/salas/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  }, roomId);
}

test.describe('E2E Full-Stack: edição de turma, problema e sessão', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('edita turma, problema e sessão com persistência real no PostgreSQL', async ({ page }) => {
    await loginAsTeacher(page);
    const suffix = Date.now().toString().slice(-4);
    const room = await createIsolatedRoom(page, `Engenharia Edit ${suffix} - TP01`);

    try {
      const problem = await apiPost<{ id: string }>(page, `/api/salas/${room.id}/problemas`, {
        titulo: `Problema Original ${suffix}`,
      });
      await apiPost<{ id: string }>(page, `/api/salas/${room.id}/problemas/${problem.id}/sessoes`, {
        titulo: `Sessão Original ${suffix}`,
        descricao: 'Descrição inicial',
        data: '10-12-2026',
      });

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
      await deleteRoom(page, room.id);
    }
  });
});
