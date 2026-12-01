import { test, expect } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

interface CreatedRoom {
  id: string;
  nome: string;
  codigoSala: string;
}

test.describe.configure({ mode: 'serial' });

let carlos: AuthSession;
let maria: AuthSession;
let student: AuthSession;

test.beforeAll(async () => {
  await skipIfBackendUnavailable();
  carlos = await signInViaApi('carlos@uefs.br');
  maria = await signInViaApi('maria@uefs.br');
  student = await signInViaApi('20240002@discente.uefs.br');
});

async function createRoom(token: string, nome: string): Promise<CreatedRoom> {
  return apiRequest<CreatedRoom>(token, '/salas', {
    method: 'POST',
    body: JSON.stringify({
      nome,
      codigoDisciplina: 'EXA801',
      semestre: '2026.2',
    }),
  });
}

async function deleteRoomSilently(token: string, roomId?: string) {
  if (!roomId) return;
  try {
    await apiRequest(token, `/salas/${roomId}`, { method: 'DELETE' });
  } catch {
    // ignore cleanup failures
  }
}

test.describe('Rooms Page (Full-Stack E2E)', () => {
  const suffix = Date.now();
  const alphaName = `E2E Sala Alpha ${suffix}`;
  const betaName = `E2E Sala Beta ${suffix}`;
  const coTutorRoomName = `E2E Sala CoTutor ${suffix}`;
  let alphaRoom: CreatedRoom;
  let betaRoom: CreatedRoom;
  let coTutorRoom: CreatedRoom;

  test.beforeAll(async () => {
    alphaRoom = await createRoom(carlos.token, alphaName);
    betaRoom = await createRoom(carlos.token, betaName);
    coTutorRoom = await createRoom(maria.token, coTutorRoomName);
    await apiRequest(maria.token, `/salas/${coTutorRoom.id}/professores`, {
      method: 'POST',
      body: JSON.stringify({ professorId: carlos.usuario.id }),
    });
  });

  test.afterAll(async () => {
    await deleteRoomSilently(carlos.token, alphaRoom?.id);
    await deleteRoomSilently(carlos.token, betaRoom?.id);
    await deleteRoomSilently(maria.token, coTutorRoom?.id);
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, carlos);
    await page.goto('/turmas');
    await expect(page.getByRole('heading', { level: 3, name: alphaName })).toBeVisible();
  });

  test('should display room list with count and cards', async ({ page }) => {
    await expect(
      page.getByRole('heading', { level: 2, name: /Minhas turmas · \d+/ }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: alphaName })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: betaName })).toBeVisible();
  });

  test('should filter rooms when typing in search field', async ({ page }) => {
    const searchInput = page.getByPlaceholder('Pesquisar turma');
    await searchInput.fill(alphaName);

    await expect(page.getByRole('heading', { level: 2, name: 'Minhas turmas · 1' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: alphaName })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: betaName })).not.toBeVisible();
  });

  test('should show empty message when search matches no rooms', async ({ page }) => {
    const searchInput = page.getByPlaceholder('Pesquisar turma');
    await searchInput.fill(`Matemática Quântica Inexistente ${suffix}`);

    await expect(page.getByText('Nenhuma turma encontrada.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: alphaName })).not.toBeVisible();
  });

  test('should show owner badge and blocked warning modal when owner tries to leave own room', async ({
    page,
  }) => {
    await expect(page.getByRole('button', { name: /sair da turma/i })).toHaveCount(0);

    await page.getByRole('button', { name: /ações de turma/i }).click();
    await page.getByRole('button', { name: 'Sair de uma turma' }).click();

    await expect(page.getByText('Professor responsável').first()).toBeVisible();

    await page.getByRole('button', { name: `Sair da turma ${alphaName}` }).click();

    const dialog = page.getByRole('dialog', { name: 'Não é possível sair da turma' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(
        'O professor responsável não pode sair da turma. Transfira a responsabilidade ou exclua a sala.',
      ),
    ).toBeVisible();

    await dialog.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: alphaName })).toBeVisible();
  });

  test('should show leave room button when teacher is a co-tutor and activates leave mode', async ({
    page,
  }) => {
    await page.getByPlaceholder('Pesquisar turma').fill(coTutorRoomName);
    await expect(page.getByRole('heading', { level: 3, name: coTutorRoomName })).toBeVisible();
    await expect(page.getByRole('button', { name: /sair da turma/i })).not.toBeVisible();

    await page.getByRole('button', { name: /ações de turma/i }).click();
    await page.getByRole('button', { name: 'Sair de uma turma' }).click();

    await expect(
      page.getByRole('button', { name: `Sair da turma ${coTutorRoomName}` }),
    ).toBeVisible();
    await expect(page.getByText('Professor responsável')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();
  });
});

test.describe('Student Voluntary Room Leave flow (Full-Stack E2E)', () => {
  const suffix = Date.now();
  const roomName = `E2E Aluno Sair ${suffix}`;
  let studentRoom: CreatedRoom;

  test.beforeAll(async () => {
    studentRoom = await createRoom(carlos.token, roomName);
    await apiRequest(student.token, '/salas/ingressar/codigo', {
      method: 'POST',
      body: JSON.stringify({ codigoSala: studentRoom.codigoSala }),
    });
  });

  test.afterAll(async () => {
    await deleteRoomSilently(carlos.token, studentRoom?.id);
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, student);
    await page.goto('/turmas');
    await page.getByPlaceholder('Pesquisar turma').fill(roomName);
    await expect(page.getByRole('heading', { level: 3, name: roomName })).toBeVisible();
  });

  test('should display room and reveal leave button when student activates leave mode', async ({
    page,
  }) => {
    await expect(page.getByRole('button', { name: /sair da turma/i })).not.toBeVisible();

    await page.getByRole('button', { name: /ações de turma/i }).click();
    await page.getByRole('button', { name: 'Sair de uma turma' }).click();

    await expect(page.getByRole('button', { name: `Sair da turma ${roomName}` })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();

    await page.getByRole('button', { name: 'Concluir' }).click();
    await expect(page.getByRole('button', { name: /sair da turma/i })).not.toBeVisible();
  });

  test('should open confirmation modal and cancel room exit without leaving', async ({ page }) => {
    await page.getByRole('button', { name: /ações de turma/i }).click();
    await page.getByRole('button', { name: 'Sair de uma turma' }).click();

    await page.getByRole('button', { name: `Sair da turma ${roomName}` }).click();

    const dialog = page.getByRole('dialog', { name: 'Sair da turma?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(roomName)).toBeVisible();
    await expect(dialog.getByText(/ao sair da turma, você perderá o acesso às/i)).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancelar' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: roomName })).toBeVisible();
  });

  test('should confirm leave room via real API, remove card and persist across reload', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /ações de turma/i }).click();
    await page.getByRole('button', { name: 'Sair de uma turma' }).click();

    await page.getByRole('button', { name: `Sair da turma ${roomName}` }).click();

    const dialog = page.getByRole('dialog', { name: 'Sair da turma?' });
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Sim, sair da turma' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: roomName })).not.toBeVisible();
    await expect(page.getByText('Você saiu da turma com sucesso.')).toBeVisible();

    await page.reload();
    await page.getByPlaceholder('Pesquisar turma').fill(roomName);
    await expect(page.getByText('Nenhuma turma encontrada.')).toBeVisible();
  });
});

test.describe('Room Deletion Flow (ManageRoomsPage Full-Stack E2E)', () => {
  const suffix = Date.now();
  const ownerRoomName = `E2E Excluir Owner ${suffix}`;
  const coTutorRoomName = `E2E Excluir CoTutor ${suffix}`;
  const rejectedRoomName = `E2E Excluir Erro ${suffix}`;
  let ownerRoom: CreatedRoom;
  let coTutorRoom: CreatedRoom;
  let rejectedRoom: CreatedRoom;

  test.beforeAll(async () => {
    ownerRoom = await createRoom(carlos.token, ownerRoomName);
    rejectedRoom = await createRoom(carlos.token, rejectedRoomName);
    coTutorRoom = await createRoom(maria.token, coTutorRoomName);
    await apiRequest(maria.token, `/salas/${coTutorRoom.id}/professores`, {
      method: 'POST',
      body: JSON.stringify({ professorId: carlos.usuario.id }),
    });
  });

  test.afterAll(async () => {
    await deleteRoomSilently(carlos.token, ownerRoom?.id);
    await deleteRoomSilently(carlos.token, rejectedRoom?.id);
    await deleteRoomSilently(maria.token, coTutorRoom?.id);
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, carlos);
    await page.goto('/turmas/gerenciar');
    await expect(page.getByRole('heading', { level: 3, name: coTutorRoomName })).toBeVisible();
  });

  test('should show blocked warning modal when co-tutor tries to delete room', async ({ page }) => {
    await page.getByRole('button', { name: `Excluir ${coTutorRoomName}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('heading', { name: 'Não é possível excluir a turma' }),
    ).toBeVisible();
    await expect(
      dialog.getByText(
        'Você não possui permissão para excluir esta turma. Apenas o professor responsável pode realizar a exclusão.',
      ),
    ).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Sim, excluir turma' })).not.toBeVisible();

    await dialog.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: coTutorRoomName })).toBeVisible();
  });

  test('should allow owner to delete room successfully via real API and persist', async ({
    page,
  }) => {
    await page.getByRole('button', { name: `Excluir ${ownerRoomName}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Excluir turma?' })).toBeVisible();
    await expect(
      dialog.getByText(/esta ação excluirá permanentemente a turma e todos os/i),
    ).toBeVisible();

    await dialog.getByRole('button', { name: 'Sim, excluir turma' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('Turma excluída com sucesso!')).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: ownerRoomName })).not.toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { level: 3, name: ownerRoomName })).not.toBeVisible();
  });

  test('should show error in modal when API rejects deletion with 403', async ({ page }) => {
    // Force 403 ONLY on DELETE to test defensive UI error handling
    await page.route(`**/api/salas/${rejectedRoom.id}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Apenas o professor responsável pode realizar esta ação.',
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: `Excluir ${rejectedRoomName}` }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Sim, excluir turma' }).click();

    await expect(
      dialog.getByRole('heading', { name: 'Não é possível excluir a turma' }),
    ).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Apenas o professor responsável pode realizar esta ação.',
    );
    await expect(dialog.getByRole('button', { name: 'Entendi' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: rejectedRoomName })).toBeVisible();
  });
});
