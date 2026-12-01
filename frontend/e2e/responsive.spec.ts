import { test, expect, type Page } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
];

const AUTH_ROUTES = ['/entrar', '/cadastro', '/recuperar-senha'];

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

let teacherSession: AuthSession;
let editableRoomId: string;

test.beforeAll(async () => {
  await skipIfBackendUnavailable();
  teacherSession = await signInViaApi('carlos@uefs.br');
  const rooms = await apiRequest<Array<{ id: string; professorResponsavelId: string }>>(
    teacherSession.token,
    '/salas',
  );
  const ownedRoom = rooms.find((room) => room.professorResponsavelId === teacherSession.usuario.id);
  expect(ownedRoom).toBeDefined();
  editableRoomId = ownedRoom!.id;
});

for (const viewport of VIEWPORTS) {
  test.describe(`Responsive layout at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    for (const route of AUTH_ROUTES) {
      test(`should not scroll horizontally on ${route}`, async ({ page }) => {
        await page.goto(route);
        await expect(page.locator('form')).toBeVisible();
        await expectNoHorizontalScroll(page);
      });
    }

    test('should not scroll horizontally on /turmas/nova', async ({ page }) => {
      await applySession(page, teacherSession);
      await page.goto('/turmas/nova');
      await expect(page.locator('form')).toBeVisible();
      await expectNoHorizontalScroll(page);
    });

    test('should not scroll horizontally on /turmas/:id/editar', async ({ page }) => {
      await applySession(page, teacherSession);
      await page.goto(`/turmas/${editableRoomId}/editar`);
      await expect(page.locator('form')).toBeVisible();
      await expectNoHorizontalScroll(page);
    });

    test('should keep the account menu within the viewport on /turmas', async ({ page }) => {
      await applySession(page, teacherSession);
      await page.goto('/turmas');
      await page.getByRole('button', { name: 'Abrir menu da conta' }).click();

      const close = page.getByRole('button', { name: 'Fechar menu' });
      await expect(close).toBeVisible();
      await expect(close).toBeInViewport();
      await expectNoHorizontalScroll(page);
    });

    test('should align the FAB with the header avatar on /turmas', async ({ page }) => {
      await applySession(page, teacherSession);
      await page.goto('/turmas');
      await expect(page.getByRole('button', { name: 'Ações de turma' })).toBeVisible();

      const avatar = await page.getByRole('button', { name: 'Abrir menu da conta' }).boundingBox();
      const fab = await page.getByRole('button', { name: 'Ações de turma' }).boundingBox();
      expect(
        Math.abs(fab!.x + fab!.width / 2 - (avatar!.x + avatar!.width / 2)),
      ).toBeLessThanOrEqual(1);
    });
  });
}
