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

test.describe('E2E Full-Stack: fórmula da nota final do problema', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('exibe estado vazio sem sessões, persiste pesos ponderados e restaura média simples', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Fórmula Final ${Date.now()}`);

    try {
      const problem = await apiPost<{ id: string }>(page, `/api/salas/${room.id}/problemas`, {
        titulo: 'Problema Fórmula E2E',
      });

      const formulaUrl = `/turmas/${room.id}/problemas/${problem.id}/formula`;
      await page.goto(formulaUrl);
      await expect(page.getByText('Nenhuma sessão cadastrada para este problema.')).toBeVisible({
        timeout: 10_000,
      });

      await apiPost(page, `/api/salas/${room.id}/problemas/${problem.id}/sessoes`, {
        titulo: 'Sessão 1 — Abertura',
        descricao: null,
        data: '10-12-2026',
      });
      await apiPost(page, `/api/salas/${room.id}/problemas/${problem.id}/sessoes`, {
        titulo: 'Sessão 2 — Fechamento',
        descricao: null,
        data: '17-12-2026',
      });

      await page.reload();

      await expect(page.getByText('Média simples', { exact: true })).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.getByText('50,0% da nota')).toHaveCount(2);

      const increaseSecond = page.getByRole('button', { name: /Aumentar nota de/ }).nth(1);
      await increaseSecond.click();
      await increaseSecond.click();

      await expect(page.getByText('Média ponderada', { exact: true })).toBeVisible();
      await expect(page.getByText('25,0% da nota')).toBeVisible();
      await expect(page.getByText('75,0% da nota')).toBeVisible();

      await page.getByRole('button', { name: 'Salvar fórmula' }).click();
      await expect(page.getByText('Fórmula da nota final salva com sucesso.')).toBeVisible();

      await page.reload();
      await expect(page.getByText('Média ponderada', { exact: true })).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.getByText('25,0% da nota')).toBeVisible();
      await expect(page.getByText('75,0% da nota')).toBeVisible();

      await page.getByRole('button', { name: 'Restaurar padrão' }).click();
      await expect(page.getByText('Média simples restaurada com sucesso.')).toBeVisible();
      await expect(page.getByText('Média simples', { exact: true })).toBeVisible();
      await expect(page.getByText('50,0% da nota')).toHaveCount(2);

      await page.reload();
      await expect(page.getByText('Média simples', { exact: true })).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.getByText('50,0% da nota')).toHaveCount(2);
    } finally {
      await deleteRoom(page, room.id);
    }
  });
});
