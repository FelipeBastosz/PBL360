import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedShell } from './helpers/terms';

const OWNER_SESSION = {
  token: 'mock-owner-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-1',
    nome: 'Carlos Silva',
    email: 'carlos@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const COTUTOR_SESSION = {
  token: 'mock-cotutor-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-2',
    nome: 'Maria Santos',
    email: 'maria@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const ROOM = {
  id: 'room-1',
  nome: 'Engenharia de Software - TP01',
  codigoDisciplina: 'EXA801',
  semestre: '2026.2',
  codigoSala: 'ABC123',
  professorResponsavelId: 'tutor-1',
  totalAlunos: 2,
};

const STUDENTS = [
  {
    id: 'st-1',
    nome: 'Ana Souza',
    email: '20240001@discente.uefs.br',
    matricula: '20240001',
    dataEntrada: '2026-10-01T12:00:00.000Z',
  },
  {
    id: 'st-2',
    nome: 'Bruno Lima',
    email: '20240002@discente.uefs.br',
    matricula: '20240002',
    dataEntrada: '2026-10-02T12:00:00.000Z',
  },
];

const INITIAL_TUTORS = [
  { id: 'tutor-1', nome: 'Carlos Silva', email: 'carlos@uefs.br', responsavel: true },
];

async function setupUser(page: Page, session: typeof OWNER_SESSION | typeof COTUTOR_SESSION) {
  await page.addInitScript((s) => {
    localStorage.setItem('pbl360.session', JSON.stringify(s));
  }, session);
  await mockAuthenticatedShell(page);
  await page.route('**/api/usuarios/*/foto', (route) => route.fulfill({ status: 404 }));
  await page.route('**/api/salas/room-1/conversas**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
}

test.describe('Room Members & Co-Tutor Management', () => {
  test('lists students and tutors, filters by name, and opens member details sheets', async ({
    page,
  }) => {
    await setupUser(page, OWNER_SESSION);

    await page.route('**/api/salas/room-1', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ROOM) }),
    );
    await page.route('**/api/salas/room-1/alunos', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(STUDENTS),
      }),
    );
    await page.route('**/api/salas/room-1/professores', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(INITIAL_TUTORS),
      }),
    );

    await page.goto('/turmas/room-1/participantes');

    await expect(page.getByRole('button', { name: 'Ver detalhes de Ana Souza' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver detalhes de Bruno Lima' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver detalhes de Carlos Silva' })).toBeVisible();

    const search = page.getByLabel('Buscar por nome');
    await search.fill('Ana');
    await expect(page.getByRole('button', { name: 'Ver detalhes de Ana Souza' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver detalhes de Bruno Lima' })).toHaveCount(0);

    await search.fill('Inexistente');
    await expect(page.getByText('Ninguém encontrado com esse nome.').first()).toBeVisible();

    await search.fill('');
    await page.getByRole('button', { name: 'Ver detalhes de Ana Souza' }).click();
    const studentSheet = page.getByRole('dialog', { name: 'Detalhes do Aluno' });
    await expect(studentSheet).toBeVisible();
    await expect(studentSheet.getByText('20240001', { exact: true })).toBeVisible();
    await expect(
      studentSheet.getByRole('link', { name: 'Ver evolução nas sessões' }),
    ).toHaveAttribute('href', '/turmas/room-1/participantes/st-1/evolucao');
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Ver detalhes de Carlos Silva' }).click();
    const tutorSheet = page.getByRole('dialog', { name: 'Detalhes do Professor' });
    await expect(tutorSheet.getByText('Responsável pela turma')).toBeVisible();
  });

  test('owner views student invite code, adds a co-tutor, and removes the co-tutor', async ({
    page,
  }) => {
    await setupUser(page, OWNER_SESSION);
    let tutors = [...INITIAL_TUTORS];

    await page.route('**/api/salas/room-1', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ROOM) }),
    );
    await page.route('**/api/salas/room-1/problemas', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/salas/room-1/professores', async (route) => {
      if (route.request().method() === 'POST') {
        tutors = [
          ...tutors,
          { id: 'tutor-2', nome: 'Maria Santos', email: 'maria@uefs.br', responsavel: false },
        ];
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(tutors[1]),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(tutors),
      });
    });
    await page.route('**/api/salas/room-1/professores/tutor-2', (route) => {
      tutors = tutors.filter((t) => t.id !== 'tutor-2');
      return route.fulfill({ status: 204 });
    });
    await page.route('**/api/usuarios/professores**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'tutor-2', nome: 'Maria Santos', email: 'maria@uefs.br' }]),
      }),
    );

    await page.goto('/turmas/room-1/problemas');
    await page.getByRole('button', { name: /Convidar/ }).click();

    const dialog = page.getByRole('dialog', { name: 'Convidar para a turma' });
    await expect(dialog.getByText('ABC123').first()).toBeVisible();

    await dialog.getByRole('tab', { name: 'Professores' }).click();
    await expect(dialog.getByText('Professores da turma · 1 professor')).toBeVisible();

    await dialog.getByLabel('Buscar professor por nome ou e-mail').fill('maria');
    await dialog.getByRole('button', { name: 'Adicionar Maria Santos' }).click();
    await expect(dialog.getByText('Professores da turma · 2 professores')).toBeVisible();

    await dialog.getByRole('button', { name: 'Remover Maria Santos' }).click();
    await dialog.getByRole('button', { name: 'Remover', exact: true }).click();
    await expect(dialog.getByText('Professores da turma · 1 professor')).toBeVisible();
  });

  test('restricts co-tutor from inviting or removing tutors in the invite sheet', async ({
    page,
  }) => {
    await setupUser(page, COTUTOR_SESSION);

    await page.route('**/api/salas/room-1', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ROOM) }),
    );
    await page.route('**/api/salas/room-1/problemas', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.route('**/api/salas/room-1/professores', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          ...INITIAL_TUTORS,
          { id: 'tutor-2', nome: 'Maria Santos', email: 'maria@uefs.br', responsavel: false },
        ]),
      }),
    );

    await page.goto('/turmas/room-1/problemas');
    await page.getByRole('button', { name: /Convidar/ }).click();

    const dialog = page.getByRole('dialog', { name: 'Convidar para a turma' });
    await dialog.getByRole('tab', { name: 'Professores' }).click();

    await expect(
      dialog.getByText(
        'Só o professor responsável pela turma pode convidar ou remover professores.',
      ),
    ).toBeVisible();
    await expect(dialog.getByLabel('Buscar professor por nome ou e-mail')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Remover / })).toHaveCount(0);
  });
});
