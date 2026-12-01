import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsStudent,
  loginAsTeacher,
  logout,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

const PDF_BYTES = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n';

async function getAuthSession(page: Page): Promise<{ token: string; firstName: string }> {
  return page.evaluate(() => {
    const stored = localStorage.getItem('pbl360.session');
    if (!stored) throw new Error('Sessão não encontrada no localStorage.');
    const parsed = JSON.parse(stored) as { token?: string; usuario?: { nome?: string } };
    if (!parsed.token) throw new Error('Token não encontrado na sessão.');
    const firstName = parsed.usuario?.nome?.trim().split(/\s+/)[0] ?? '';
    return { token: parsed.token, firstName };
  });
}

async function sendApi<T>(
  request: APIRequestContext,
  token: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  data?: unknown,
): Promise<T> {
  const res = await request.fetch(path, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  if (!res.ok()) {
    throw new Error(`Falha em ${method} ${path}: HTTP ${res.status()} - ${await res.text()}`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

async function loginViaApi(request: APIRequestContext, email: string) {
  const res = await request.post('/api/autenticacao/login', {
    data: { email, senha: 'senha-secreta' },
  });
  if (!res.ok()) {
    throw new Error(`Falha ao autenticar ${email}: HTTP ${res.status()} - ${await res.text()}`);
  }
  const body = (await res.json()) as { token: string; usuario: { id: string; nome: string } };
  return {
    token: body.token,
    userId: body.usuario.id,
    firstName: body.usuario.nome.trim().split(/\s+/)[0] ?? '',
  };
}

async function loginAsSecondStudent(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('Email Institucional').fill('20240002@discente.uefs.br');
  await page.getByPlaceholder('Informe sua senha').fill('senha-secreta');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/turmas/, { timeout: 10_000 });
  await page.evaluate(async () => {
    const stored = localStorage.getItem('pbl360.session');
    const token = stored ? (JSON.parse(stored) as { token?: string }).token : undefined;
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const statusRes = await fetch('/api/usuarios/meu-aceite-termo', { headers });
    if (!statusRes.ok) return;
    const status = (await statusRes.json()) as { aceito: boolean; versaoVigente: string };
    if (!status.aceito) {
      await fetch('/api/usuarios/meu-aceite-termo', {
        method: 'POST',
        headers,
        body: JSON.stringify({ versao: status.versaoVigente }),
      });
    }
  });
  await page.goto('/turmas');
}

async function getRoomCode(request: APIRequestContext, token: string, roomId: string) {
  const body = await sendApi<{ codigoSala: string }>(request, token, 'GET', `/api/salas/${roomId}`);
  return body.codigoSala;
}

async function createProblem(
  request: APIRequestContext,
  token: string,
  roomId: string,
  titulo: string,
) {
  return sendApi<{ id: string }>(request, token, 'POST', `/api/salas/${roomId}/problemas`, {
    titulo,
    descricao: 'Problema para teste E2E de anexos da sessão.',
    dataInicio: '01-04-2026',
    dataFim: '30-04-2026',
  });
}

async function createSession(
  request: APIRequestContext,
  token: string,
  roomId: string,
  problemId: string,
  titulo: string,
) {
  return sendApi<{ id: string }>(
    request,
    token,
    'POST',
    `/api/salas/${roomId}/problemas/${problemId}/sessoes`,
    { titulo, descricao: 'Sessão de teste E2E.', data: '10-04-2026' },
  );
}

async function joinRoomByCode(request: APIRequestContext, token: string, codigoSala: string) {
  await sendApi<void>(request, token, 'POST', '/api/salas/ingressar/codigo', { codigoSala });
}

async function assignTableSecretary(
  request: APIRequestContext,
  teacherToken: string,
  sessionId: string,
  studentId: string,
) {
  await sendApi<void>(
    request,
    teacherToken,
    'PUT',
    `/api/sessoes/${sessionId}/papeis/${studentId}`,
    {
      papel: 'SECRETARIO_MESA',
      transferir: true,
    },
  );
}

async function uploadSessionAttachment(
  request: APIRequestContext,
  token: string,
  sessionId: string,
  fileName: string,
  category: 'RELATORIO_MESA' | 'ANEXO_SESSAO',
) {
  const form = new FormData();
  form.append('arquivo', new File([PDF_BYTES], fileName, { type: 'application/pdf' }));
  form.append('categoria', category);
  const res = await request.post(`/api/sessoes/${sessionId}/anexos`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: form,
  });
  if (!res.ok()) {
    throw new Error(`Falha ao enviar anexo: HTTP ${res.status()} - ${await res.text()}`);
  }
}

async function deleteRoom(request: APIRequestContext, token: string, roomId: string) {
  const res = await request.delete(`/api/salas/${roomId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok() && res.status() !== 404) {
    throw new Error(`Falha ao limpar sala ${roomId}: HTTP ${res.status()}`);
  }
}

async function selectFileOnInput(
  page: Page,
  label: string,
  options: { name: string; mimeType: string; content?: string; sizeBytes?: number } | null,
) {
  await page.getByLabel(label).evaluate((el, fileOpts) => {
    const input = el as HTMLInputElement;
    const dt = new DataTransfer();
    if (fileOpts) {
      const payload = fileOpts.sizeBytes
        ? [new Uint8Array(fileOpts.sizeBytes)]
        : [fileOpts.content ?? ''];
      dt.items.add(new File(payload, fileOpts.name, { type: fileOpts.mimeType }));
    }
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, options);
}

test.describe('E2E Full-Stack: categorias de anexos na tela da sessão', () => {
  const createdRoomIds: string[] = [];
  let teacherToken: string | null = null;

  async function setupSession(page: Page, roomLabel: string) {
    await loginAsTeacher(page);
    const { token } = await getAuthSession(page);
    teacherToken = token;
    const room = await createIsolatedRoom(page, `${roomLabel} ${Date.now()}`);
    createdRoomIds.push(room.id);
    const codigoSala = await getRoomCode(page.request, token, room.id);
    const problem = await createProblem(page.request, token, room.id, 'Problema 1 - Anexos');
    const session = await createSession(page.request, token, room.id, problem.id, 'Sessão 1');
    const ana = await loginViaApi(page.request, '20240001@discente.uefs.br');
    await joinRoomByCode(page.request, ana.token, codigoSala);
    await assignTableSecretary(page.request, token, session.id, ana.userId);
    return { room, problem, session, token, codigoSala, ana };
  }

  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test.afterEach(async ({ request }) => {
    if (!teacherToken || createdRoomIds.length === 0) return;
    const roomIds = createdRoomIds.splice(0);
    const token = teacherToken;
    teacherToken = null;
    for (const roomId of roomIds) {
      await deleteRoom(request, token, roomId);
    }
  });

  test('secretário da mesa gerencia relatório de mesa e anexos isolados por categoria sem classificar pelo nome', async ({
    page,
  }) => {
    const { room, problem, session } = await setupSession(page, 'Turma Anexos Sec');
    const sessionUrl = `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session.id}`;

    await page.goto(sessionUrl);
    const reportRegion = page.getByRole('region', { name: 'Relatório de Mesa' });
    const docsRegion = page.getByRole('region', { name: 'Anexos da Sessão' });

    await expect(reportRegion.getByText('Nenhum relatório anexado ainda.')).toBeVisible();
    await expect(reportRegion.getByText('0 relatórios')).toBeVisible();
    await expect(reportRegion.getByRole('button', { name: /Adicionar Relatório/ })).toHaveCount(0);
    await expect(docsRegion.getByText('Nenhum documento anexado ainda.')).toBeVisible();
    await expect(docsRegion.getByText('0 arquivos')).toBeVisible();
    await expect(docsRegion.getByRole('button', { name: /Adicionar Documento/ })).toBeVisible();

    await selectFileOnInput(page, 'Documento PDF', {
      name: 'relatorio-mesa-falso.pdf',
      mimeType: 'application/pdf',
      content: PDF_BYTES,
    });
    await expect(page.getByText('Documento anexado.')).toBeVisible();
    await expect(docsRegion.getByText('relatorio-mesa-falso.pdf')).toBeVisible();
    await expect(docsRegion.getByText('1 arquivo')).toBeVisible();
    await expect(reportRegion.getByText('relatorio-mesa-falso.pdf')).toHaveCount(0);
    await expect(reportRegion.getByText('0 relatórios')).toBeVisible();

    await selectFileOnInput(page, 'Documento PDF', {
      name: 'notas.txt',
      mimeType: 'text/plain',
      content: 'texto',
    });
    await expect(page.getByText('Envie um arquivo PDF.')).toBeVisible();

    await selectFileOnInput(page, 'Documento PDF', {
      name: 'enorme.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 10 * 1024 * 1024 + 1,
    });
    await expect(page.getByText('O arquivo deve ter no máximo 10 MB.')).toBeVisible();

    await logout(page);
    await loginAsStudent(page);
    await page.goto(sessionUrl);

    await expect(reportRegion.getByRole('button', { name: /Adicionar Relatório/ })).toBeVisible();
    await selectFileOnInput(page, 'Relatório de Mesa PDF', null);
    await expect(reportRegion.getByText('0 relatórios')).toBeVisible();

    await selectFileOnInput(page, 'Relatório de Mesa PDF', {
      name: 'ata-sessao-1.pdf',
      mimeType: 'application/pdf',
      content: PDF_BYTES,
    });
    await expect(page.getByText('Relatório anexado.')).toBeVisible();
    await expect(reportRegion.getByText('ata-sessao-1.pdf')).toBeVisible();
    await expect(reportRegion.getByText(/Enviado por Ana/)).toBeVisible();
    await expect(reportRegion.getByText('1 relatório')).toBeVisible();
    await expect(docsRegion.getByText('ata-sessao-1.pdf')).toHaveCount(0);
    await expect(reportRegion.getByRole('button', { name: /Adicionar Relatório/ })).toHaveCount(0);

    const downloadPromise = page.waitForEvent('download');
    await reportRegion.getByRole('button', { name: 'Baixar ata-sessao-1.pdf' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('ata-sessao-1.pdf');
    expect(await download.failure()).toBeNull();

    await reportRegion.getByRole('button', { name: 'Excluir ata-sessao-1.pdf' }).click();
    await reportRegion.getByRole('button', { name: 'Cancelar' }).click();
    await expect(reportRegion.getByText('ata-sessao-1.pdf')).toBeVisible();
    await expect(reportRegion.getByRole('button', { name: /Adicionar Relatório/ })).toHaveCount(0);

    await reportRegion.getByRole('button', { name: 'Excluir ata-sessao-1.pdf' }).click();
    await expect(reportRegion.getByText('Excluir este relatório?')).toBeVisible();
    await reportRegion.getByRole('button', { name: 'Excluir', exact: true }).click();

    await expect(page.getByText('Relatório excluído.')).toBeVisible();
    await expect(reportRegion.getByText('Nenhum relatório anexado ainda.')).toBeVisible();
    await expect(reportRegion.getByRole('button', { name: /Adicionar Relatório/ })).toBeVisible();
  });

  test('não-secretário e professor só visualizam e baixam o relatório de mesa enquanto mantêm permissões em anexos da sessão', async ({
    page,
  }) => {
    const { room, problem, session, codigoSala, ana } = await setupSession(
      page,
      'Turma Permissões',
    );
    const joao = await loginViaApi(page.request, '20240002@discente.uefs.br');
    await joinRoomByCode(page.request, joao.token, codigoSala);
    await uploadSessionAttachment(
      page.request,
      ana.token,
      session.id,
      'ata-oficial.pdf',
      'RELATORIO_MESA',
    );
    await uploadSessionAttachment(
      page.request,
      ana.token,
      session.id,
      'anotacao-ana.pdf',
      'ANEXO_SESSAO',
    );

    const sessionUrl = `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session.id}`;
    await logout(page);
    await loginAsSecondStudent(page);
    await page.goto(sessionUrl);

    const reportRegion = page.getByRole('region', { name: 'Relatório de Mesa' });
    const docsRegion = page.getByRole('region', { name: 'Anexos da Sessão' });

    await expect(reportRegion.getByText('ata-oficial.pdf')).toBeVisible();
    await expect(reportRegion.getByRole('button', { name: /Adicionar Relatório/ })).toHaveCount(0);
    await expect(reportRegion.getByRole('button', { name: 'Excluir ata-oficial.pdf' })).toHaveCount(
      0,
    );

    const downloadPromise = page.waitForEvent('download');
    await reportRegion.getByRole('button', { name: 'Baixar ata-oficial.pdf' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('ata-oficial.pdf');
    expect(await download.failure()).toBeNull();

    await expect(docsRegion.getByText('anotacao-ana.pdf')).toBeVisible();
    await expect(docsRegion.getByRole('button', { name: 'Excluir anotacao-ana.pdf' })).toHaveCount(
      0,
    );

    await selectFileOnInput(page, 'Documento PDF', {
      name: 'anotacao-joao.pdf',
      mimeType: 'application/pdf',
      content: PDF_BYTES,
    });
    await expect(page.getByText('Documento anexado.')).toBeVisible();
    await docsRegion.getByRole('button', { name: 'Excluir anotacao-joao.pdf' }).click();
    await docsRegion.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Documento excluído.')).toBeVisible();

    await logout(page);
    await loginAsTeacher(page);
    await page.goto(sessionUrl);

    await expect(reportRegion.getByText('ata-oficial.pdf')).toBeVisible();
    await expect(reportRegion.getByRole('button', { name: /Adicionar Relatório/ })).toHaveCount(0);
    await expect(reportRegion.getByRole('button', { name: 'Excluir ata-oficial.pdf' })).toHaveCount(
      0,
    );

    await docsRegion.getByRole('button', { name: 'Excluir anotacao-ana.pdf' }).click();
    await docsRegion.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Documento excluído.')).toBeVisible();
  });

  test('mantém layout móvel sem overflow horizontal e ações acessíveis por teclado', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const { room, problem, session, ana } = await setupSession(page, 'Turma Mobile Anexos');
    await uploadSessionAttachment(
      page.request,
      ana.token,
      session.id,
      'guia-mobile.pdf',
      'ANEXO_SESSAO',
    );

    await logout(page);
    await loginAsStudent(page);
    await page.goto(`/turmas/${room.id}/problemas/${problem.id}/sessoes/${session.id}`);

    const reportRegion = page.getByRole('region', { name: 'Relatório de Mesa' });
    const docsRegion = page.getByRole('region', { name: 'Anexos da Sessão' });
    await expect(reportRegion).toBeVisible();
    await expect(docsRegion.getByText('guia-mobile.pdf')).toBeVisible();

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasOverflow).toBe(false);

    const deleteBtn = docsRegion.getByRole('button', { name: 'Excluir guia-mobile.pdf' });
    await deleteBtn.focus();
    await page.keyboard.press('Enter');

    const confirmGroup = docsRegion.getByRole('group', {
      name: 'Confirmar exclusão de guia-mobile.pdf',
    });
    await expect(confirmGroup).toBeVisible();

    const cancelBtn = confirmGroup.getByRole('button', { name: 'Cancelar' });
    await cancelBtn.focus();
    await page.keyboard.press('Enter');

    await expect(confirmGroup).toHaveCount(0);
    await expect(docsRegion.getByText('guia-mobile.pdf')).toBeVisible();
  });
});
