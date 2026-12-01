import { test, expect } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsCoTutor,
  loginAsTeacher,
  logout,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

test.describe('E2E Full-Stack: transferência de propriedade da turma', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('transfere a propriedade da turma para o co-tutor com sucesso', async ({ page }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Transferência Flow ${Date.now()}`, {
      addCoTutor: true,
    });

    await page.goto(`/turmas/${room.id}/problemas`);
    const fabButton = page.getByRole('button', { name: 'Ações de problema' });
    await fabButton.click();

    const transferAction = page.getByRole('button', { name: 'Transferir turma' });
    await expect(transferAction).toBeVisible();
    await transferAction.click();

    const modal = page.getByRole('dialog', { name: 'Transferir propriedade da turma' });
    await expect(modal).toBeVisible();

    const transferButton = modal.getByRole('button', { name: 'Transferir' });
    await expect(transferButton).toBeDisabled();

    await modal.getByLabel('Novo professor responsável').selectOption({ label: 'Maria Santos' });
    await expect(transferButton).toBeEnabled();
    await transferButton.click();

    const confirmModal = page.getByRole('dialog', { name: 'Confirmar transferência' });
    await expect(confirmModal).toBeVisible();
    await expect(confirmModal.getByText('Maria Santos')).toBeVisible();

    await confirmModal.getByRole('button', { name: 'Confirmar transferência' }).click();

    await expect(confirmModal).not.toBeVisible();
    await expect(modal).not.toBeVisible();
    await expect(page.getByText('Propriedade da turma transferida com sucesso!')).toBeVisible();

    await fabButton.click();
    await expect(page.getByRole('button', { name: 'Transferir turma' })).not.toBeVisible();
    await fabButton.click();

    await logout(page);
    await loginAsCoTutor(page);
    await page.goto(`/turmas/${room.id}/problemas`);
    const cotutorFab = page.getByRole('button', { name: 'Ações de problema' });
    await cotutorFab.click();
    await expect(page.getByRole('button', { name: 'Transferir turma' })).toBeVisible();
  });

  test('exibe aviso de co-tutor necessário e transiciona para aba de professores', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Sem CoTutor ${Date.now()}`, {
      addCoTutor: false,
    });

    await page.goto(`/turmas/${room.id}/problemas`);
    const fabButton = page.getByRole('button', { name: 'Ações de problema' });
    await fabButton.click();

    const transferAction = page.getByRole('button', { name: 'Transferir turma' });
    await transferAction.click();

    const modal = page.getByRole('dialog', { name: 'Transferir propriedade da turma' });
    await expect(modal).toBeVisible();
    await expect(
      page.getByText(/Não há outros professores vinculados a esta turma no momento/),
    ).toBeVisible();

    const addTutorButton = modal.getByRole('button', { name: 'Adicionar co-tutor' });
    await addTutorButton.click();

    const inviteSheet = page.getByRole('dialog', { name: 'Convidar para a turma' });
    await expect(inviteSheet).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Professores' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  test('cancela o modal de confirmação e mantém o titular como proprietário', async ({ page }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Cancela ${Date.now()}`, {
      addCoTutor: true,
    });

    await page.goto(`/turmas/${room.id}/problemas`);
    const fabButton = page.getByRole('button', { name: 'Ações de problema' });
    await fabButton.click();
    await page.getByRole('button', { name: 'Transferir turma' }).click();

    const modal = page.getByRole('dialog', { name: 'Transferir propriedade da turma' });
    await modal.getByLabel('Novo professor responsável').selectOption({ label: 'Maria Santos' });
    await modal.getByRole('button', { name: 'Transferir' }).click();

    const confirmModal = page.getByRole('dialog', { name: 'Confirmar transferência' });
    await expect(confirmModal).toBeVisible();

    await confirmModal.getByRole('button', { name: 'Cancelar' }).click();
    await expect(confirmModal).not.toBeVisible();
    await expect(modal).toBeVisible();

    await modal.getByRole('button', { name: 'Cancelar' }).click();
    await expect(modal).not.toBeVisible();

    await fabButton.click();
    await expect(page.getByRole('button', { name: 'Transferir turma' })).toBeVisible();
  });
});
