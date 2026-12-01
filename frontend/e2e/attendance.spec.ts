import { test, expect, type Page, type Response } from '@playwright/test';
import { requireBackend } from './helpers/api';
import {
  closeSharedPage,
  createProblemQuickly,
  createSessionQuickly,
  fillLoginForm,
  loginThroughUi,
  openRoomBySearch,
  openSharedPage,
  SEED_TEACHER,
  setupIsolatedRoomWithStudents,
  shortRunId,
} from './helpers/journeys';

const ROOM_DEFAULTS = { codigoDisciplina: 'EXA123', semestre: '2026.2' };

const isAttendanceSave = (response: Response) =>
  [
    response.request().method() === 'PUT',
    /\/api\/sessoes\/[^/]+\/chamada$/.test(new URL(response.url()).pathname),
    response.ok(),
  ].every(Boolean);

async function openPresenceSheetByLongPress(page: Page, studentName: string, chipLabel: string) {
  const chip = page.getByRole('button', { name: chipLabel });
  await expect(chip).toBeVisible();
  await chip.hover();
  await page.mouse.down();

  const sheet = page.getByRole('dialog', { name: studentName });
  await expect(sheet).toBeVisible();
  await page.mouse.up();
  await expect(sheet).toBeVisible();

  return sheet;
}

async function prepareAttendanceRoom(page: Page, roomName: string) {
  await loginThroughUi(page, SEED_TEACHER.email);
  await setupIsolatedRoomWithStudents(page, { nome: roomName, ...ROOM_DEFAULTS });
  await page.reload();
  await openRoomBySearch(page, roomName);
}

test.beforeAll(requireBackend);

test.describe.serial('E2E Full-Stack: chamada com assentos e justificativa', () => {
  const runId = shortRunId();
  const roomName = `Turma Chamada E2E ${runId}`;
  const problemTitle = `Problema Chamada E2E ${runId}`;
  const sessionTitle = `Sessão Chamada E2E ${runId}`;
  const justificationText = `Participação em atividade acadêmica externa (${runId})`;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    page = await openSharedPage(browser);
  });

  test.afterAll(async () => {
    await closeSharedPage(page);
  });

  test.describe('acesso ao estado inicial', () => {
    test('abre a turma isolada pela busca', async () => {
      await page.goto('/entrar');
      await expect(page.getByLabel('Email Institucional')).toBeVisible();
      await fillLoginForm(page, SEED_TEACHER.email, SEED_TEACHER.password);
      await expect(page).toHaveURL(/\/turmas/, { timeout: 10000 });

      await setupIsolatedRoomWithStudents(page, { nome: roomName, ...ROOM_DEFAULTS });
      await page.reload();

      await page.getByPlaceholder('Pesquisar turma').fill(roomName);
      const roomHeading = page.getByRole('heading', { level: 3, name: roomName });
      await expect(roomHeading).toBeVisible({ timeout: 10000 });
      await roomHeading.click();
      await expect(page).toHaveURL(/\/turmas\/[a-zA-Z0-9-]+\/problemas/, { timeout: 10000 });
    });

    test('cria o problema pela interface', async () => {
      const problemFabBtn = page.getByRole('button', { name: 'Ações de problema' });
      await expect(problemFabBtn).toBeVisible();
      await problemFabBtn.click();

      const createProblemOption = page.getByRole('button', { name: 'Criar novo problema' });
      await expect(createProblemOption).toBeVisible();
      await createProblemOption.click();

      const problemModal = page.getByRole('dialog');
      await expect(problemModal).toBeVisible();
      await expect(problemModal.getByRole('heading', { name: 'Criar Problema' })).toBeVisible();
      await page.getByLabel('Título do Problema').fill(problemTitle);
      await problemModal.getByRole('button', { name: 'Criar Problema' }).click();
      await expect(problemModal).not.toBeVisible();
    });

    test('abre o problema recém-criado', async () => {
      const newProblemCard = page.getByRole('heading', { level: 3, name: problemTitle });
      await expect(newProblemCard).toBeVisible({ timeout: 10000 });
      await newProblemCard.click();
      await expect(page).toHaveURL(/\/turmas\/[a-zA-Z0-9-]+\/problemas\/[a-zA-Z0-9-]+$/, {
        timeout: 10000,
      });
    });

    test('abre o modal de criação de sessão', async () => {
      const sessionFabBtn = page.getByRole('button', { name: 'Ações da sessão' });
      await expect(sessionFabBtn).toBeVisible();
      await sessionFabBtn.click();

      const createSessionOption = page.getByRole('button', { name: 'Criar nova sessão' });
      await expect(createSessionOption).toBeVisible();
      await createSessionOption.click();

      const sessionModal = page.getByRole('dialog');
      await expect(sessionModal).toBeVisible();
      await expect(sessionModal.getByRole('heading', { name: 'Criar Sessão' })).toBeVisible();
    });

    test('cria a sessão pela interface', async () => {
      const sessionModal = page.getByRole('dialog');
      await page.getByLabel('Título da Sessão').fill(sessionTitle);
      await page
        .getByLabel('Descrição da Sessão')
        .fill(`Sessão criada para teste E2E de chamada (${runId}).`);
      await page.getByLabel('Data da Sessão').fill('25/11/2026');
      await sessionModal.getByRole('button', { name: 'Criar sessão' }).click();
      await expect(sessionModal).not.toBeVisible();

      const createdSessionCard = page.getByRole('heading', {
        level: 3,
        name: new RegExp(sessionTitle),
      });
      await expect(createdSessionCard).toBeVisible({ timeout: 10000 });
      await createdSessionCard.click();
      await expect(page).toHaveURL(
        /\/turmas\/[a-zA-Z0-9-]+\/problemas\/[a-zA-Z0-9-]+\/sessoes\/[a-zA-Z0-9-]+$/,
        { timeout: 10000 },
      );
    });

    test('abre a chamada pelo link da sessão', async () => {
      await expect(page.getByRole('heading', { name: 'Anexos da Sessão' })).toBeVisible({
        timeout: 10000,
      });
      await page.getByRole('link', { name: /Chamada/i }).click();
      await expect(page).toHaveURL(
        /\/turmas\/[a-zA-Z0-9-]+\/problemas\/[a-zA-Z0-9-]+\/sessoes\/[a-zA-Z0-9-]+\/chamada$/,
        { timeout: 10000 },
      );

      await expect(page.getByRole('region', { name: 'Chamada na mesa' })).toBeVisible({
        timeout: 10000,
      });
      await expect(
        page.getByRole('heading', { level: 1, name: `Chamada - ${problemTitle}` }),
      ).toBeVisible();
    });

    test('mostra a chamada sem alterações pendentes', async () => {
      await expect(page.getByText(`${sessionTitle} · 25/11`)).toBeVisible();

      const saveButton = page.getByRole('button', { name: 'Salvar chamada' });
      await expect(saveButton).toBeVisible();
      await expect(saveButton).toBeDisabled();
      await expect(page.getByText('Há alterações não salvas.')).toHaveCount(0);
    });

    test('zera os contadores da mesa', async () => {
      const tableSection = page.getByRole('region', { name: 'Chamada na mesa' });
      await expect(tableSection.getByRole('term')).toHaveText([
        'Presentes',
        'Atrasados',
        'Justificados',
        'Ausentes',
      ]);
      await expect(tableSection.getByRole('definition')).toHaveText(['0', '0', '0', '0']);

      const carometroSection = page.getByRole('region', { name: 'Carômetro — fora da mesa' });
      await expect(carometroSection).toBeVisible();
      await expect(carometroSection.getByText('3 alunos')).toBeVisible();
    });

    test('lista os três alunos fora da mesa', async () => {
      await expect(page.getByRole('button', { name: 'Ana Souza, fora da mesa' })).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Beatriz Oliveira, fora da mesa' }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'João Silva, fora da mesa' })).toBeVisible();
    });

    test('mostra os três lugares livres', async () => {
      const tutorialTable = page.getByRole('group', { name: 'Mesa tutorial' });
      await expect(tutorialTable.getByRole('button', { name: 'Lugar 1, livre' })).toBeVisible();
      await expect(tutorialTable.getByRole('button', { name: 'Lugar 2, livre' })).toBeVisible();
      await expect(tutorialTable.getByRole('button', { name: 'Lugar 3, livre' })).toBeVisible();
    });
  });

  test.describe('alocação de assentos com presenças', () => {
    test('senta Ana Souza no lugar escolhido', async () => {
      const tutorialTable = page.getByRole('group', { name: 'Mesa tutorial' });
      const anaChip = page.getByRole('button', { name: 'Ana Souza, fora da mesa' });
      await anaChip.click();
      await expect(anaChip).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page.getByText('Toque em um lugar da mesa para sentar Ana Souza.'),
      ).toBeVisible();

      await tutorialTable.getByRole('button', { name: 'Lugar 2, livre' }).click();

      await expect(
        tutorialTable.getByRole('button', { name: 'Lugar 2: Ana Souza, Presente' }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ana Souza, fora da mesa' })).toHaveCount(0);
    });

    test('atualiza as pendências depois de sentar Ana', async () => {
      const carometroSection = page.getByRole('region', { name: 'Carômetro — fora da mesa' });
      await expect(carometroSection.getByText('2 alunos')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeDisabled();
      await expect(
        page.getByText(
          'Defina a presença ou ausência de 2 alunos restantes para salvar a chamada.',
        ),
      ).toBeVisible();
    });

    test('marca Beatriz como ausente', async () => {
      const beatrizSheet = await openPresenceSheetByLongPress(
        page,
        'Beatriz Oliveira',
        'Beatriz Oliveira, fora da mesa',
      );
      await expect(beatrizSheet.getByText('Fora da mesa • Sem registro')).toBeVisible();
      await beatrizSheet.getByRole('radio', { name: 'Ausente' }).click();
      await expect(beatrizSheet).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Beatriz Oliveira, fora da mesa, Ausente' }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeDisabled();
      await expect(
        page.getByText('Defina a presença ou ausência de 1 aluno restante para salvar a chamada.'),
      ).toBeVisible();
    });

    test('abre o campo de justificativa de João', async () => {
      const joaoSheet = await openPresenceSheetByLongPress(
        page,
        'João Silva',
        'João Silva, fora da mesa',
      );
      await expect(joaoSheet.getByText('Fora da mesa • Sem registro')).toBeVisible();
      await joaoSheet.getByRole('radio', { name: 'Justificado' }).click();

      await expect(joaoSheet.getByLabel('Justificativa')).toBeVisible();
      await expect(joaoSheet.getByPlaceholder('Ex.: atestado médico')).toBeVisible();
    });

    test('habilita salvar após justificar a falta de João', async () => {
      const joaoSheet = page.getByRole('dialog', { name: 'João Silva' });
      await joaoSheet.getByLabel('Justificativa').fill(justificationText);
      await joaoSheet.getByRole('button', { name: 'Justificar falta' }).click();

      await expect(joaoSheet).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'João Silva, fora da mesa, Justificado' }),
      ).toBeVisible();

      const tableSection = page.getByRole('region', { name: 'Chamada na mesa' });
      await expect(tableSection.getByRole('definition')).toHaveText(['1', '0', '1', '1']);
      await expect(page.getByText('Há alterações não salvas.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeEnabled();
    });
  });

  test.describe('persistência real no banco', () => {
    test('salva a chamada no PostgreSQL', async () => {
      const saveButton = page.getByRole('button', { name: 'Salvar chamada' });
      const saveResponsePromise = page.waitForResponse(isAttendanceSave);

      await saveButton.click();
      const saveResponse = await saveResponsePromise;
      expect(saveResponse.status()).toBe(200);

      await expect(page.getByText('Chamada salva.')).toBeVisible();
      await expect(saveButton).toBeDisabled();
      await expect(page.getByText('Há alterações não salvas.')).toHaveCount(0);
    });

    test('mantém os assentos após recarregar', async () => {
      await page.reload();

      await expect(page.getByRole('region', { name: 'Chamada na mesa' })).toBeVisible({
        timeout: 10000,
      });

      const reloadedTable = page.getByRole('group', { name: 'Mesa tutorial' });
      await expect(
        reloadedTable.getByRole('button', { name: 'Lugar 2: Ana Souza, Presente' }),
      ).toBeVisible();
      await expect(reloadedTable.getByRole('button', { name: 'Lugar 1, livre' })).toBeVisible();
      await expect(reloadedTable.getByRole('button', { name: 'Lugar 3, livre' })).toBeVisible();
    });

    test('mantém as ausências após recarregar', async () => {
      const reloadedTableSection = page.getByRole('region', { name: 'Chamada na mesa' });
      await expect(
        page.getByRole('button', { name: 'Beatriz Oliveira, fora da mesa, Ausente' }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'João Silva, fora da mesa, Justificado' }),
      ).toBeVisible();

      await expect(reloadedTableSection.getByRole('definition')).toHaveText(['1', '0', '1', '1']);
      await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeDisabled();
      await expect(page.getByText('Há alterações não salvas.')).toHaveCount(0);
    });

    test('mantém a justificativa de João após recarregar', async () => {
      const persistedJoaoSheet = await openPresenceSheetByLongPress(
        page,
        'João Silva',
        'João Silva, fora da mesa, Justificado',
      );
      await expect(persistedJoaoSheet.getByText('Fora da mesa • Justificado')).toBeVisible();
      await persistedJoaoSheet.getByRole('radio', { name: 'Justificado' }).click();
      await expect(persistedJoaoSheet.getByLabel('Justificativa')).toHaveValue(justificationText);
      await persistedJoaoSheet.getByRole('button', { name: 'Fechar' }).click();
      await expect(persistedJoaoSheet).not.toBeVisible();
    });
  });
});

test.describe.serial('E2E Full-Stack: bloqueio da chamada com alunos pendentes', () => {
  const runId = shortRunId();
  const roomName = `Turma Chamada Completa ${runId}`;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    page = await openSharedPage(browser);
  });

  test.afterAll(async () => {
    await closeSharedPage(page);
  });

  test('abre a chamada da sessão recém-criada', async () => {
    await prepareAttendanceRoom(page, roomName);
    await createProblemQuickly(page, `Problema Chamada Completa ${runId}`);
    await createSessionQuickly(page, {
      title: `Sessão Chamada Completa ${runId}`,
      description: `Sessão MEL56.1 (${runId}).`,
      date: '26/11/2026',
    });
    await expect(page).toHaveURL(
      /\/turmas\/[a-zA-Z0-9-]+\/problemas\/[a-zA-Z0-9-]+\/sessoes\/[a-zA-Z0-9-]+$/,
      { timeout: 10000 },
    );
    await page.getByRole('link', { name: /Chamada Mesa tutorial/i }).click();
    await expect(page).toHaveURL(/\/chamada$/, { timeout: 10000 });
  });

  test('exige a presença de todos os alunos antes de salvar', async () => {
    await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeDisabled();
    await expect(
      page.getByText('Defina a presença ou ausência de 3 alunos restantes para salvar a chamada.'),
    ).toBeVisible();
  });

  test('rejeita chamada incompleta na API com 422', async () => {
    const sessionId = new URL(page.url()).pathname.split('/').at(-2)!;
    const token = await page.evaluate(
      () => (JSON.parse(localStorage.getItem('pbl360.session')!) as { token: string }).token,
    );
    const headers = { Authorization: `Bearer ${token}` };
    const current = await page.request.get(`/api/sessoes/${sessionId}/chamada`, { headers });
    const data = (await current.json()) as { alunos: Array<{ alunoId: string }> };
    const putRes = await page.request.put(`/api/sessoes/${sessionId}/chamada`, {
      headers,
      data: { registros: [{ alunoId: data.alunos[0]!.alunoId, status: 'PRESENTE', lugar: 1 }] },
    });

    expect(putRes.status()).toBe(422);
    expect(((await putRes.json()) as { message?: string }).message).toBe(
      'Defina a presença ou ausência de todos os alunos da turma antes de salvar a chamada.',
    );
  });

  test('reduz as pendências ao sentar Ana', async () => {
    await page.getByRole('button', { name: 'Ana Souza, fora da mesa' }).click();
    await page.getByRole('button', { name: 'Lugar 1, livre' }).click();
    await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeDisabled();
    await expect(
      page.getByText('Defina a presença ou ausência de 2 alunos restantes para salvar a chamada.'),
    ).toBeVisible();
  });

  test('libera salvar com Restantes ausentes', async () => {
    await page.getByRole('button', { name: 'Restantes ausentes' }).click();
    await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Restantes ausentes' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Todos presentes' })).toBeEnabled();
  });

  test('coloca todos os alunos na mesa com Todos presentes', async () => {
    await page.getByRole('button', { name: 'Todos presentes' }).click();
    await expect(page.getByText('Todos os alunos estão na mesa.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeEnabled();
  });

  test('persiste todos presentes após recarregar', async () => {
    await page.getByRole('button', { name: 'Salvar chamada' }).click();
    await expect(page.getByText('Chamada salva.')).toBeVisible();

    await page.reload();
    const tableSection = page.getByRole('region', { name: 'Chamada na mesa' });
    await expect(tableSection.getByRole('definition')).toHaveText(['3', '0', '0', '0']);
  });
});

test.describe.serial('E2E Full-Stack: chamada pré-preenchida pela sessão anterior', () => {
  const runId = shortRunId();
  const roomName = `Turma Prefill E2E ${runId}`;
  const firstSessionTitle = `Sessão 1 Prefill ${runId}`;
  const secondSessionTitle = `Sessão 2 Prefill ${runId}`;
  let page: Page;
  let problemUrl = '';

  test.beforeAll(async ({ browser }) => {
    page = await openSharedPage(browser);
  });

  test.afterAll(async () => {
    await closeSharedPage(page);
  });

  test('cria o problema da turma pré-preenchida', async () => {
    await prepareAttendanceRoom(page, roomName);
    await createProblemQuickly(page, `Problema Prefill E2E ${runId}`);
    await expect(page).toHaveURL(/\/problemas\/[a-zA-Z0-9-]+$/, { timeout: 10000 });
    problemUrl = page.url();
  });

  test('salva a primeira sessão apenas com Ana presente', async () => {
    await createSessionQuickly(page, {
      title: firstSessionTitle,
      description: `Sessão 1 (${runId}).`,
      date: '25/11/2026',
    });
    await expect(page).toHaveURL(/\/sessoes\/[a-zA-Z0-9-]+$/, { timeout: 10000 });
    await page.getByRole('link', { name: /Chamada Mesa tutorial/i }).click();
    await expect(page).toHaveURL(/\/chamada$/, { timeout: 10000 });

    await page.getByRole('button', { name: 'Ana Souza, fora da mesa' }).click();
    await page.getByRole('button', { name: 'Lugar 1, livre' }).click();
    await page.getByRole('button', { name: 'Restantes ausentes' }).click();
    await page.getByRole('button', { name: 'Salvar chamada' }).click();
    await expect(page.getByText('Chamada salva.')).toBeVisible();
  });

  test('pré-preenche a segunda sessão com a mesa anterior', async () => {
    await page.goto(problemUrl);
    await createSessionQuickly(page, {
      title: secondSessionTitle,
      description: `Sessão 2 (${runId}).`,
      date: '28/11/2026',
    });
    await expect(page).toHaveURL(/\/sessoes\/[a-zA-Z0-9-]+$/, { timeout: 10000 });
    await page.getByRole('link', { name: /Chamada Mesa tutorial/i }).click();
    await expect(page).toHaveURL(/\/chamada$/, { timeout: 10000 });

    await expect(page.getByText('Mesa preenchida conforme a sessão de 25/11')).toBeVisible();
  });

  test('não infere presença dos alunos ausentes antes', async () => {
    await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeDisabled();
    await expect(
      page.getByText('Defina a presença ou ausência de 2 alunos restantes para salvar a chamada.'),
    ).toBeVisible();
  });

  test('libera salvar com Todos presentes', async () => {
    await page.getByRole('button', { name: 'Todos presentes' }).click();
    await expect(page.getByRole('button', { name: 'Salvar chamada' })).toBeEnabled();
  });

  test('marca Ana como atrasada', async () => {
    await page.getByRole('button', { name: 'Lugar 1: Ana Souza, Presente' }).click();
    const anaSheet = page.getByRole('dialog', { name: 'Ana Souza' });
    await expect(anaSheet).toBeVisible();
    await anaSheet.getByRole('radio', { name: 'Atrasado' }).click();
    await expect(anaSheet.getByRole('radio', { name: 'Atrasado' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await anaSheet.getByRole('button', { name: 'Fechar' }).click();
    await expect(anaSheet).not.toBeVisible();
  });

  test('persiste o atraso de Ana após recarregar', async () => {
    await page.getByRole('button', { name: 'Salvar chamada' }).click();
    await expect(page.getByText('Chamada salva.')).toBeVisible();

    await page.reload();
    const tableSection = page.getByRole('region', { name: 'Chamada na mesa' });
    await expect(tableSection.getByRole('definition')).toHaveText(['2', '1', '0', '0']);
    await expect(page.getByRole('button', { name: 'Lugar 1: Ana Souza, Atrasado' })).toBeVisible();
  });
});
