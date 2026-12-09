import { test, expect } from '@playwright/test';
import {
  apiRequest,
  applySession,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

interface PerformanceTable {
  id: string;
  nome: string;
  isDefault?: boolean;
  padrao?: boolean;
  professorId?: string | null;
}

test.describe.configure({ mode: 'serial' });

let carlos: AuthSession;
let maria: AuthSession;
const createdCarlosTableIds: string[] = [];
const createdMariaTableIds: string[] = [];

test.beforeAll(async () => {
  await skipIfBackendUnavailable();
  carlos = await signInViaApi('carlos@uefs.br');
  maria = await signInViaApi('maria@uefs.br');
});

async function createTable(token: string, nome: string): Promise<PerformanceTable> {
  return apiRequest<PerformanceTable>(token, '/tabelas-desempenho', {
    method: 'POST',
    body: JSON.stringify({
      nome,
      descricao: 'Fórmula criada por teste E2E Full-Stack.',
      criterios: [
        {
          nome: 'Comportamento e Postura',
          descricao: 'Pontualidade, ética e respeito mútuo no grupo.',
          peso: 5,
          ordem: 1,
        },
        {
          nome: 'Domínio do Conteúdo',
          descricao: 'Profundidade teórica e articulação dos objetivos.',
          peso: 5,
          ordem: 2,
        },
      ],
    }),
  });
}

async function deleteTableSilently(token: string, id?: string) {
  if (!id) return;
  try {
    await apiRequest(token, `/tabelas-desempenho/${id}`, { method: 'DELETE' });
  } catch {
    // ignore cleanup failures
  }
}

test.afterAll(async () => {
  for (const id of createdCarlosTableIds) await deleteTableSilently(carlos?.token, id);
  for (const id of createdMariaTableIds) await deleteTableSilently(maria?.token, id);
});

test.describe('Performance Tables - Creation and Weight Rules (Full-Stack E2E)', () => {
  const suffix = Date.now();

  test.beforeEach(async ({ page }) => {
    await applySession(page, carlos);
  });

  test('keeps save button disabled and displays balance warning while total weight is not 10', async ({
    page,
  }) => {
    await page.goto('/formulas/nova');

    await expect(page.getByRole('heading', { level: 1, name: /nova fórmula/i })).toBeVisible();
    await expect(page.getByText('Soma dos pesos', { exact: true })).toBeVisible();
    await expect(page.getByText('0 / 10')).toBeVisible();
    await expect(
      page.getByText('A soma dos pesos deve ser exatamente 10 (atual: 0).'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar Fórmula' })).toBeDisabled();
  });

  test('enforces weight bounds [0, 10] and formats typed dot to comma with at most one decimal place', async ({
    page,
  }) => {
    await page.goto('/formulas/nova');

    await page.getByRole('button', { name: '+Adicionar critério' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Novo Critério' })).toBeVisible();

    const nameInput = page.getByLabel('Nome do critério');
    const weightInput = page.getByLabel('Peso (0 a 10)');

    await expect(weightInput).toHaveAttribute('aria-valuemin', '0');
    await expect(weightInput).toHaveAttribute('aria-valuemax', '10');

    await nameInput.fill('Critério Teste');
    await weightInput.fill('4.55');
    await expect(weightInput).toHaveValue('4,5');

    await weightInput.fill('15');
    await expect(weightInput).toHaveValue('4,5');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText('Critério Teste')).toBeVisible();
    await expect(page.getByText('4,5 / 10')).toBeVisible();
  });

  test('allows adding criteria exceeding 10 without blocking and enables save once balanced at 10', async ({
    page,
  }) => {
    await page.goto('/formulas/nova');

    await page.getByRole('button', { name: '+Adicionar critério' }).click();
    await page.getByLabel('Nome do critério').fill('Critério 1');
    const weightInput1 = page.getByLabel('Peso (0 a 10)');
    await weightInput1.fill('6.5');
    await expect(weightInput1).toHaveValue('6,5');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();

    await expect(page.getByText('Critério 1')).toBeVisible();
    await expect(page.getByText('6,5 / 10')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar Fórmula' })).toBeDisabled();

    await page.getByRole('button', { name: '+Adicionar critério' }).click();
    await page.getByLabel('Nome do critério').fill('Critério 2');
    const weightInput2 = page.getByLabel('Peso (0 a 10)');
    await weightInput2.fill('5.5');
    await expect(weightInput2).toHaveValue('5,5');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();

    await expect(page.getByText('12 / 10')).toBeVisible();
    await expect(page.getByText('A soma dos pesos ultrapassou 10 (total: 12).')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar Fórmula' })).toBeDisabled();

    await page.getByRole('button', { name: 'Editar critério Critério 2' }).click();
    const editWeight = page.getByRole('spinbutton', { name: 'Peso' });
    await editWeight.fill('3.5');
    await expect(editWeight).toHaveValue('3,5');
    await page.getByRole('button', { name: 'Salvar Edição' }).click();

    await expect(page.getByText('10 / 10')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar Fórmula' })).toBeEnabled();
  });

  test('submits new performance table via real API when weights equal 10', async ({ page }) => {
    const formulaName = `E2E Fórmula Completa ${suffix}`;
    await page.goto('/formulas/nova');

    await page.locator('#title-input').fill(formulaName);
    await page.getByRole('button', { name: '+Adicionar critério' }).click();
    await page.getByLabel('Nome do critério').fill('Critério Único');
    await page.getByLabel('Peso (0 a 10)').fill('10');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();

    const savePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/tabelas-desempenho') &&
        res.request().method() === 'POST' &&
        res.ok(),
    );
    await page.getByRole('button', { name: 'Salvar Fórmula' }).click();
    const response = await savePromise;
    const created = (await response.json()) as PerformanceTable;
    createdCarlosTableIds.push(created.id);

    await expect(page).toHaveURL(/\/formulas/);
    await expect(page.getByText(formulaName)).toBeVisible();
  });
});

test.describe('Performance Tables - Edition Flow and My Formulas (Full-Stack E2E)', () => {
  const suffix = Date.now();
  const editTableName = `E2E Barema Edição ${suffix}`;
  const personalTableName = `E2E Fórmula Pessoal ${suffix}`;
  let editableTable: PerformanceTable;
  let personalTable: PerformanceTable;

  test.beforeAll(async () => {
    editableTable = await createTable(carlos.token, editTableName);
    createdCarlosTableIds.push(editableTable.id);
    personalTable = await createTable(carlos.token, personalTableName);
    createdCarlosTableIds.push(personalTable.id);
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, carlos);
  });

  test('disables concluding edit when criterion deletion breaks balance and enables when weights equal 10', async ({
    page,
  }) => {
    await page.goto(`/formulas/${editableTable.id}/editar`);

    await expect(page.getByRole('heading', { level: 1, name: editTableName })).toBeVisible();
    await expect(page.getByText('10 / 10')).toBeVisible();

    const concludeButton = page.getByRole('button', { name: 'Concluir edição' });
    await expect(concludeButton).toBeEnabled();

    await page.getByRole('button', { name: 'Excluir critério Domínio do Conteúdo' }).click();
    await expect(page.getByRole('heading', { name: 'Excluir critério?' })).toBeVisible();
    await page.getByRole('button', { name: 'Sim, excluir critério' }).click();

    await expect(concludeButton).toBeDisabled();
    await expect(page.getByText('5 / 10')).toBeVisible();
    await expect(
      page.getByText('A soma dos pesos deve ser exatamente 10 (atual: 5).'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Editar critério Comportamento e Postura' }).click();
    await page.getByRole('spinbutton', { name: 'Peso' }).fill('10');
    await page.getByRole('button', { name: 'Salvar Edição' }).click();

    await expect(page.getByText('10 / 10')).toBeVisible();
    await expect(concludeButton).toBeEnabled();
  });

  test('formats decimal weight with comma and saves edited table via real API', async ({
    page,
  }) => {
    await page.goto(`/formulas/${editableTable.id}/editar`);

    await expect(page.getByRole('heading', { level: 1, name: editTableName })).toBeVisible();
    await page.getByRole('button', { name: 'Editar critério Comportamento e Postura' }).click();

    const weightInput = page.getByRole('spinbutton', { name: 'Peso' });
    await expect(weightInput).toHaveValue('5');
    await weightInput.fill('4.55');
    await expect(weightInput).toHaveValue('4,5');
    await page.getByRole('button', { name: 'Salvar Edição' }).click();

    await expect(page.getByText('4,5', { exact: true })).toBeVisible();
    await expect(page.getByText('9,5 / 10')).toBeVisible();

    await page.getByRole('button', { name: 'Editar critério Domínio do Conteúdo' }).click();
    await page.getByRole('spinbutton', { name: 'Peso' }).fill('5.5');
    await page.getByRole('button', { name: 'Salvar Edição' }).click();
    await expect(page.getByText('10 / 10')).toBeVisible();

    await page.getByRole('button', { name: 'Concluir edição' }).click();
    await expect(
      page.getByRole('heading', { name: 'Salvar alterações na fórmula?' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar e salvar' }).click();

    await expect(page).toHaveURL(/\/formulas/);
  });

  test('creates and edits personal formula in My Formulas via real API', async ({ page }) => {
    const newPersonalName = `E2E Algoritmos Pessoal ${suffix}`;
    await page.goto('/minhas-formulas/nova');

    await expect(page.getByRole('heading', { level: 1, name: 'Nova fórmula' })).toBeVisible();
    await page.locator('#title-input').fill(newPersonalName);

    await page.getByRole('button', { name: '+Adicionar critério' }).click();
    await page.getByLabel('Nome do critério').fill('Raciocínio');
    await page.getByLabel('Peso (0 a 10)').fill('4.5');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText('4,5 / 10')).toBeVisible();

    await page.getByRole('button', { name: '+Adicionar critério' }).click();
    await page.getByLabel('Nome do critério').fill('Implementação');
    await page.getByLabel('Peso (0 a 10)').fill('5.5');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText('10 / 10')).toBeVisible();

    const createPromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/tabelas-desempenho') &&
        res.request().method() === 'POST' &&
        res.ok(),
    );
    await page.getByRole('button', { name: 'Salvar Fórmula' }).click();
    const created = (await (await createPromise).json()) as PerformanceTable;
    createdCarlosTableIds.push(created.id);

    await expect(page).toHaveURL(/\/minhas-formulas/);
    await expect(page.getByText(newPersonalName)).toBeVisible();

    // Edit personal formula
    await page.goto(`/minhas-formulas/${personalTable.id}/editar`);
    await expect(page.getByRole('heading', { level: 1, name: personalTableName })).toBeVisible();
    await page.getByRole('button', { name: 'Concluir edição' }).click();

    await expect(page.getByText('Salvar alterações na fórmula?')).toBeVisible();
    await expect(page.getByText(/apenas na sua fórmula original/i)).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar e salvar' }).click();
    await expect(page).toHaveURL(/\/minhas-formulas/);
  });
});

test.describe('Performance Tables - Co-tutor Flow (Full-Stack E2E)', () => {
  const suffix = Date.now();
  const sharedName = `E2E Barema Compartilhado ${suffix}`;
  const mariaOwnName = `E2E Fórmula Maria ${suffix}`;
  let sharedRoomId: string;
  let sharedTable: PerformanceTable;
  let mariaTable: PerformanceTable;
  let defaultTable: PerformanceTable;

  test.beforeAll(async () => {
    const room = await apiRequest<{ id: string }>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Sala Barema ${suffix}`,
        codigoDisciplina: 'EXA801',
        semestre: '2026.2',
      }),
    });
    sharedRoomId = room.id;

    await apiRequest(carlos.token, `/salas/${room.id}/professores`, {
      method: 'POST',
      body: JSON.stringify({ professorId: maria.usuario.id }),
    });

    sharedTable = await createTable(carlos.token, sharedName);
    createdCarlosTableIds.push(sharedTable.id);

    const problem = await apiRequest<{ id: string }>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: `E2E Problema Barema ${suffix}`,
        descricao: 'Vincula barema compartilhado.',
        dataInicio: '01-08-2026',
        dataFim: '15-08-2026',
      }),
    });

    const session = await apiRequest<{ id: string }>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: `Sessão Barema ${suffix}`,
          descricao: 'Usa barema compartilhado.',
          data: '05-08-2026',
        }),
      },
    );

    await apiRequest(carlos.token, `/sessoes/${session.id}/tabela`, {
      method: 'PUT',
      body: JSON.stringify({ tabelaId: sharedTable.id, aplicarNasSeguintes: false }),
    });

    const evalConfig = await apiRequest<{ tabela: PerformanceTable }>(
      maria.token,
      `/sessoes/${session.id}/configuracao-avaliacao`,
    );
    sharedTable = evalConfig.tabela;

    mariaTable = await createTable(maria.token, mariaOwnName);
    createdMariaTableIds.push(mariaTable.id);

    const allTables = await apiRequest<PerformanceTable[]>(maria.token, '/tabelas-desempenho');
    defaultTable = allTables.find((t) => t.isDefault || t.padrao || t.professorId === null)!;
    expect(defaultTable).toBeDefined();
  });

  test.afterAll(async () => {
    if (carlos && sharedRoomId) {
      try {
        await apiRequest(carlos.token, `/salas/${sharedRoomId}`, { method: 'DELETE' });
      } catch {
        // ignore cleanup failures
      }
    }
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, maria);
  });

  test('co-tutor views shared formula details with criteria, weights and informative banner', async ({
    page,
  }) => {
    await page.goto(`/formulas/${sharedTable.id}`);

    await expect(page.getByRole('heading', { level: 1, name: sharedName })).toBeVisible();
    const sharedBanner = page.getByRole('status');
    await expect(sharedBanner).toBeVisible();
    await expect(sharedBanner).toContainText('Fórmula compartilhada da turma');

    await expect(page.getByText('Comportamento e Postura')).toBeVisible();
    await expect(page.getByText('Domínio do Conteúdo')).toBeVisible();
    await expect(page.locator('[role="alert"]')).not.toBeVisible();
  });

  test('does not display shared banner when co-tutor views own formula or default formula', async ({
    page,
  }) => {
    await page.goto(`/formulas/${mariaTable.id}`);
    await expect(page.getByRole('heading', { level: 1, name: mariaOwnName })).toBeVisible();
    await expect(page.getByRole('status')).not.toBeVisible();

    await page.goto(`/formulas/${defaultTable.id}`);
    await expect(page.getByRole('heading', { level: 1, name: defaultTable.nome })).toBeVisible();
    await expect(page.getByRole('status')).not.toBeVisible();
  });
});
