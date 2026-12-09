import { expect, test } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

test.describe('E2E Full-Stack: fórmula da nota final do problema', () => {
  let carlos: AuthSession;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
  });

  test('exibe estado vazio sem sessões, persiste pesos ponderados e restaura média simples', async ({
    page,
  }) => {
    const room = await apiRequest<{ id: string }>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `Turma Fórmula Final ${Date.now()}`,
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
          body: JSON.stringify({ titulo: 'Problema Fórmula E2E' }),
        },
      );

      await applySession(page, carlos);
      const formulaUrl = `/turmas/${room.id}/problemas/${problem.id}/formula`;
      await page.goto(formulaUrl);
      await expect(page.getByText('Nenhuma sessão cadastrada para este problema.')).toBeVisible({
        timeout: 10_000,
      });

      await apiRequest(carlos.token, `/salas/${room.id}/problemas/${problem.id}/sessoes`, {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Sessão 1 — Abertura',
          descricao: null,
          data: '10-12-2026',
        }),
      });
      await apiRequest(carlos.token, `/salas/${room.id}/problemas/${problem.id}/sessoes`, {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Sessão 2 — Fechamento',
          descricao: null,
          data: '17-12-2026',
        }),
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
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' }).catch(
        () => undefined,
      );
    }
  });
});
