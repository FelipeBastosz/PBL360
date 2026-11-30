import { expect, test, type Page } from '@playwright/test';
import {
  loginAsStudent,
  loginAsTeacher,
  logout,
  openSeedProblem,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

const SEED_STUDENT = 'Ana Souza';

async function openDeliverySection(page: Page) {
  const section = page.getByRole('region', { name: 'Entrega do Problema' });
  const trigger = section.getByRole('button', { name: /Entrega do Problema/i });
  await expect(trigger).not.toHaveAccessibleName(/Carregando/);
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  return section;
}

test.describe('E2E Full-Stack: entrega individual do problema', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('aluno envia e troca o próprio link no celular e o professor vê o link atual', async ({
    page,
  }) => {
    const link = `https://drive.google.com/drive/folders/e2e-${Date.now()}`;
    const updatedLink = `https://github.com/uefs/entrega-e2e-${Date.now()}`;

    await loginAsStudent(page);
    await openSeedProblem(page);
    const studentSection = await openDeliverySection(page);

    const field = studentSection.getByRole('textbox', { name: /link da entrega/i });
    await field.fill('http://drive.google.com/sem-https');
    await studentSection.getByRole('button', { name: /meu link/i }).click();
    await expect(studentSection.getByText(/Use um link HTTPS válido/)).toBeVisible();

    await field.fill(link);
    await studentSection.getByRole('button', { name: /meu link/i }).click();
    await expect(studentSection.getByRole('link', { name: link })).toBeVisible();
    await expect(
      studentSection.getByRole('button', { name: /Entrega do Problema.*Entregue/ }),
    ).toBeVisible();

    const fitsScreen = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fitsScreen).toBe(true);

    await studentSection.getByRole('textbox', { name: /novo link da entrega/i }).fill(updatedLink);
    await studentSection.getByRole('button', { name: 'Atualizar meu link' }).click();
    await expect(studentSection.getByRole('link', { name: updatedLink })).toBeVisible();
    await expect(studentSection.getByRole('link', { name: link })).toHaveCount(0);

    await page.reload();
    const reloaded = await openDeliverySection(page);
    await expect(reloaded.getByRole('link', { name: updatedLink })).toBeVisible();

    await logout(page);
    await loginAsTeacher(page);
    await openSeedProblem(page);
    const teacherSection = await openDeliverySection(page);

    const delivered = teacherSection.getByRole('list', { name: 'Alunos que entregaram' });
    const studentRow = delivered.getByRole('listitem').filter({ hasText: SEED_STUDENT });
    await expect(studentRow.getByRole('link', { name: updatedLink })).toHaveAttribute(
      'href',
      updatedLink,
    );
    await expect(studentRow.getByRole('link', { name: link })).toHaveCount(0);
    await expect(
      teacherSection.getByRole('list', { name: 'Alunos com entrega pendente' }),
    ).not.toContainText(SEED_STUDENT);
    await expect(teacherSection.getByRole('textbox', { name: /link da entrega/i })).toHaveCount(0);
  });
});
