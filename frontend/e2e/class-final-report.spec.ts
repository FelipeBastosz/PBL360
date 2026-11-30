import { expect, test, type Page } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsStudent,
  loginAsTeacher,
  openSeedRoom,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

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

async function deleteRoomByApi(page: Page, roomId: string) {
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

test.describe('E2E Full-Stack: relatório final da turma', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('exibe notas consolidadas, alterna anonimização e baixa PDF e XLSX reais', async ({
    page,
  }) => {
    await loginAsTeacher(page);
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
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Relatório Vazio ${Date.now()}`);

    try {
      await page.goto(`/turmas/${room.id}/relatorio-final`);
      await expect(page.getByText('Nenhum problema registrado nesta turma.')).toBeVisible({
        timeout: 10_000,
      });

      await page.evaluate(async (roomId) => {
        const stored = localStorage.getItem('pbl360.session');
        const token = (JSON.parse(stored!) as { token: string }).token;
        const res = await fetch(`/api/salas/${roomId}/problemas`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ titulo: 'Problema Sem Alunos' }),
        });
        if (!res.ok) throw new Error(`Falha ao criar problema: HTTP ${res.status}`);
      }, room.id);

      await page.reload();
      await expect(page.getByText('Não há alunos vinculados a esta turma.')).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await deleteRoomByApi(page, room.id);
    }
  });

  test('bloqueia acesso de aluno com 403 real do backend', async ({ page }) => {
    await loginAsStudent(page);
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
