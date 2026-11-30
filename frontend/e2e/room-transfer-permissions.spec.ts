import { test, expect } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsCoTutor,
  loginAsStudent,
  loginAsTeacher,
  logout,
  openSeedRoom,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

test.describe('E2E Full-Stack: permissões de transferência de turma', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('não exibe opção de transferir turma no menu de ações para o co-tutor', async ({ page }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Permissão CoTutor ${Date.now()}`, {
      addCoTutor: true,
    });
    await logout(page);

    await loginAsCoTutor(page);
    await page.goto(`/turmas/${room.id}/problemas`);

    const fabButton = page.getByRole('button', { name: 'Ações de problema' });
    await fabButton.click();

    await expect(page.getByRole('button', { name: 'Transferir turma' })).not.toBeVisible();
  });

  test('não renderiza menu de ações nem opção de transferir para o aluno', async ({ page }) => {
    await loginAsStudent(page);
    await openSeedRoom(page);

    await expect(page.getByRole('button', { name: 'Ações de problema' })).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Transferir turma' })).not.toBeVisible();
  });

  test('fecha o modal de transferência ao pressionar a tecla Escape', async ({ page }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Escape ${Date.now()}`, {
      addCoTutor: true,
    });

    await page.goto(`/turmas/${room.id}/problemas`);
    const fabButton = page.getByRole('button', { name: 'Ações de problema' });
    await fabButton.click();
    await page.getByRole('button', { name: 'Transferir turma' }).click();

    const modal = page.getByRole('dialog', { name: 'Transferir propriedade da turma' });
    await expect(modal).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(modal).not.toBeVisible();
  });
});
