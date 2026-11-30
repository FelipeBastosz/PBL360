import { expect, test, type Page } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsCoTutor,
  loginAsTeacher,
  openSeedRoom,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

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

test.describe('E2E Full-Stack: participantes e co-tutores da turma', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('lista alunos e professores reais, filtra por nome e abre detalhes', async ({ page }) => {
    await loginAsTeacher(page);
    await openSeedRoom(page);

    const roomMatch = new URL(page.url()).pathname.match(/^\/turmas\/([^/]+)\/problemas$/);
    expect(roomMatch).not.toBeNull();
    const roomId = roomMatch![1];

    await page.getByRole('link', { name: /Turma Participantes da turma/i }).click();
    await expect(page).toHaveURL(`/turmas/${roomId}/participantes`, { timeout: 10_000 });

    await expect(page.getByRole('button', { name: 'Ver detalhes de Ana Souza' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: 'Ver detalhes de Carlos Mendes' })).toBeVisible();

    const search = page.getByLabel('Buscar por nome');
    await search.fill('Ana');
    await expect(page.getByRole('button', { name: 'Ver detalhes de Ana Souza' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver detalhes de João Silva' })).toHaveCount(0);

    await search.fill('NomeInexistenteXYZ');
    await expect(page.getByText('Ninguém encontrado com esse nome.').first()).toBeVisible();

    await search.fill('');
    await page.getByRole('button', { name: 'Ver detalhes de Ana Souza' }).click();
    const studentSheet = page.getByRole('dialog', { name: 'Detalhes do Aluno' });
    await expect(studentSheet).toBeVisible();
    await expect(studentSheet.getByText('20240001', { exact: true })).toBeVisible();
    await expect(
      studentSheet.getByRole('link', { name: 'Ver evolução nas sessões' }),
    ).toHaveAttribute('href', new RegExp(`/turmas/${roomId}/participantes/[^/]+/evolucao`));
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Ver detalhes de Carlos Mendes' }).click();
    const tutorSheet = page.getByRole('dialog', { name: 'Detalhes do Professor' });
    await expect(tutorSheet.getByText('Responsável pela turma')).toBeVisible();
  });

  test('responsável visualiza convite, adiciona e remove co-tutor com persistência no banco', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma CoTutor E2E ${Date.now()}`, {
      addCoTutor: false,
    });

    try {
      await page.goto(`/turmas/${room.id}/problemas`);
      await page.getByRole('button', { name: /Convidar/ }).click();

      const dialog = page.getByRole('dialog', { name: 'Convidar para a turma' });
      await expect(dialog.getByText('Código da turma')).toBeVisible();

      await dialog.getByRole('tab', { name: 'Professores' }).click();
      await expect(dialog.getByText('Professores da turma · 1 professor')).toBeVisible({
        timeout: 10_000,
      });

      await dialog.getByLabel('Buscar professor por nome ou e-mail').fill('maria@uefs.br');
      await dialog.getByRole('button', { name: 'Adicionar Maria Santos' }).click();
      await expect(dialog.getByText('Professores da turma · 2 professores')).toBeVisible({
        timeout: 10_000,
      });

      await page.reload();
      await page.getByRole('button', { name: /Convidar/ }).click();
      const reopened = page.getByRole('dialog', { name: 'Convidar para a turma' });
      await reopened.getByRole('tab', { name: 'Professores' }).click();
      await expect(reopened.getByText('Professores da turma · 2 professores')).toBeVisible({
        timeout: 10_000,
      });

      await reopened.getByRole('button', { name: 'Remover Maria Santos' }).click();
      await reopened.getByRole('button', { name: 'Remover', exact: true }).click();
      await expect(reopened.getByText('Professores da turma · 1 professor')).toBeVisible({
        timeout: 10_000,
      });
    } finally {
      await deleteRoom(page, room.id);
    }
  });

  test('co-tutor visualiza professores mas não pode convidar nem remover', async ({ page }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Restrição CoTutor ${Date.now()}`, {
      addCoTutor: true,
    });

    try {
      await page.evaluate(() => localStorage.removeItem('pbl360.session'));
      await loginAsCoTutor(page);
      await page.goto(`/turmas/${room.id}/problemas`);
      await page.getByRole('button', { name: /Convidar/ }).click();

      const dialog = page.getByRole('dialog', { name: 'Convidar para a turma' });
      await dialog.getByRole('tab', { name: 'Professores' }).click();

      await expect(
        dialog.getByText(
          'Só o professor responsável pela turma pode convidar ou remover professores.',
        ),
      ).toBeVisible({ timeout: 10_000 });
      await expect(dialog.getByLabel('Buscar professor por nome ou e-mail')).toHaveCount(0);
      await expect(dialog.getByRole('button', { name: /Remover / })).toHaveCount(0);
    } finally {
      await page.evaluate(() => localStorage.removeItem('pbl360.session'));
      await loginAsTeacher(page);
      await deleteRoom(page, room.id);
    }
  });
});
