import { expect, test, type Page } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';
import { openSeedRoom } from './helpers/fullstack';

async function downloadClassReport(
  page: Page,
  buttonLabel: 'Exportar em PDF' | 'Exportar em Excel',
  dialogTitle: 'Exportar em PDF' | 'Exportar em XLSX',
  identification: 'Nome e Matrícula' | 'Apenas Matrícula',
  extension: '.pdf' | '.xlsx',
) {
  await page.getByRole('button', { name: buttonLabel }).click();
  const dialog = page.getByRole('dialog', { name: dialogTitle });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: identification }).click();

  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Confirmar Exportação' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(new RegExp(`${extension.replace('.', '\\.')}$`));
  expect(await download.failure()).toBeNull();
}

test.describe('E2E Full-Stack: relatório final da turma', () => {
  let carlos: AuthSession;
  let student: AuthSession;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
    student = await signInViaApi('20240001@discente.uefs.br');
  });

  test('exibe notas consolidadas, alterna anonimização e baixa PDF e XLSX reais', async ({
    page,
  }) => {
    await applySession(page, carlos);
    await openSeedRoom(page);

    const roomMatch = new URL(page.url()).pathname.match(/^\/turmas\/([^/]+)\/problemas$/);
    expect(roomMatch).not.toBeNull();
    const roomId = roomMatch![1];

    await page.getByRole('button', { name: /Relatório Final/i }).click();
    await expect(page).toHaveURL(`/turmas/${roomId}/relatorio-final`, { timeout: 10_000 });

    const table = page.getByRole('table');
    await expect(table.getByText('Ana Souza')).toBeVisible({ timeout: 10_000 });

    const toggle = page.getByRole('switch', { name: 'Ocultar nomes' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(table.getByText('Ana Souza')).toHaveCount(0);
    await expect(table.getByText('20240001')).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(table.getByText('Ana Souza')).toBeVisible();

    await downloadClassReport(
      page,
      'Exportar em PDF',
      'Exportar em PDF',
      'Apenas Matrícula',
      '.pdf',
    );
    await downloadClassReport(
      page,
      'Exportar em Excel',
      'Exportar em XLSX',
      'Nome e Matrícula',
      '.xlsx',
    );
  });

  test('exibe estados vazios para turma sem problemas e turma sem alunos', async ({ page }) => {
    const room = await apiRequest<{ id: string }>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `Turma Relatório Vazio ${Date.now()}`,
        codigoDisciplina: 'EXA801',
        semestre: '2026.2',
      }),
    });

    try {
      await applySession(page, carlos);
      await page.goto(`/turmas/${room.id}/relatorio-final`);
      await expect(page.getByText('Nenhum problema registrado nesta turma.')).toBeVisible({
        timeout: 10_000,
      });

      await apiRequest(carlos.token, `/salas/${room.id}/problemas`, {
        method: 'POST',
        body: JSON.stringify({ titulo: 'Problema Sem Alunos' }),
      });

      await page.reload();
      await expect(page.getByText('Não há alunos vinculados a esta turma.')).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' }).catch(
        () => undefined,
      );
    }
  });

  test('bloqueia acesso de aluno com 403 real do backend', async ({ page }) => {
    await applySession(page, student);
    await openSeedRoom(page);
    const roomMatch = new URL(page.url()).pathname.match(/^\/turmas\/([^/]+)\/problemas$/);
    expect(roomMatch).not.toBeNull();
    const roomId = roomMatch![1];

    await page.goto(`/turmas/${roomId}/relatorio-final`);

    await expect(
      page.getByText('Você não possui permissão para acessar o relatório final desta turma.'),
    ).toBeVisible({ timeout: 10_000 });
  });
});
