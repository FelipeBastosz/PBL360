import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsStudent,
  loginAsTeacher,
  logout,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

const PDF_BYTES = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getAuthSession(page: Page): Promise<{ token: string; firstName: string }> {
  return page.evaluate(() => {
    const stored = localStorage.getItem('pbl360.session');
    if (!stored) throw new Error('Sessão não encontrada no localStorage.');
    const parsed = JSON.parse(stored) as { token?: string; usuario?: { nome?: string } };
    if (!parsed.token) throw new Error('Token não encontrado na sessão.');
    const firstName = parsed.usuario?.nome?.trim().split(/\s+/)[0] ?? '';
    if (!firstName) throw new Error('Nome do usuário não encontrado na sessão.');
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

async function loginViaApi(
  request: APIRequestContext,
  email: string,
): Promise<{ token: string; userId: string; firstName: string }> {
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

async function getRoomCode(
  request: APIRequestContext,
  token: string,
  roomId: string,
): Promise<string> {
  const body = await sendApi<{ codigoSala: string }>(request, token, 'GET', `/api/salas/${roomId}`);
  return body.codigoSala;
}

async function createProblem(
  request: APIRequestContext,
  token: string,
  roomId: string,
  payload: { titulo: string; descricao: string; dataInicio: string; dataFim: string },
): Promise<{ id: string; titulo: string }> {
  return sendApi<{ id: string; titulo: string }>(
    request,
    token,
    'POST',
    `/api/salas/${roomId}/problemas`,
    payload,
  );
}

async function createSession(
  request: APIRequestContext,
  token: string,
  roomId: string,
  problemId: string,
  payload: { titulo: string; descricao: string; data: string },
): Promise<{ id: string; titulo: string }> {
  return sendApi<{ id: string; titulo: string }>(
    request,
    token,
    'POST',
    `/api/salas/${roomId}/problemas/${problemId}/sessoes`,
    payload,
  );
}

async function uploadSessionAttachment(
  request: APIRequestContext,
  token: string,
  sessionId: string,
  payload: { fileName: string; category: 'RELATORIO_MESA' | 'ANEXO_SESSAO' },
): Promise<{ id: string; nomeArquivo: string }> {
  const form = new FormData();
  form.append('arquivo', new File([PDF_BYTES], payload.fileName, { type: 'application/pdf' }));
  form.append('categoria', payload.category);

  const res = await request.post(`/api/sessoes/${sessionId}/anexos`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: form,
  });
  if (!res.ok()) {
    throw new Error(`Falha ao enviar anexo: HTTP ${res.status()} - ${await res.text()}`);
  }
  return (await res.json()) as { id: string; nomeArquivo: string };
}

async function joinRoomByCode(request: APIRequestContext, token: string, codigoSala: string) {
  await sendApi<void>(request, token, 'POST', '/api/salas/ingressar/codigo', { codigoSala });
}

async function deleteRoom(request: APIRequestContext, token: string, roomId: string) {
  const res = await request.delete(`/api/salas/${roomId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok() && res.status() !== 404) {
    throw new Error(`Falha ao limpar sala ${roomId}: HTTP ${res.status()}`);
  }
}

test.describe('E2E Full-Stack: relatórios de mesa por problema', () => {
  const createdRoomIds: string[] = [];
  let teacherToken: string | null = null;

  async function createTrackedRoom(page: Page, name: string) {
    const auth = await getAuthSession(page);
    teacherToken = auth.token;
    const room = await createIsolatedRoom(page, name);
    createdRoomIds.push(room.id);
    return { room, token: auth.token, firstName: auth.firstName };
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

  test('professor acessa pelo problema, vê sessões em ordem cronológica, baixa relatório e volta', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const { room, token } = await createTrackedRoom(page, `Turma Relatórios Mesa ${Date.now()}`);
    const codigoSala = await getRoomCode(page.request, token, room.id);
    const studentApi = await loginViaApi(page.request, '20240001@discente.uefs.br');
    await joinRoomByCode(page.request, studentApi.token, codigoSala);

    const problem1 = await createProblem(page.request, token, room.id, {
      titulo: 'Problema 1 - Relatórios de Mesa',
      descricao: 'Problema para teste E2E de relatórios de mesa.',
      dataInicio: '01-04-2026',
      dataFim: '30-04-2026',
    });

    await createSession(page.request, token, room.id, problem1.id, {
      titulo: 'Sessão 2',
      descricao: 'Sessão posterior sem relatório.',
      data: '17-04-2026',
    });
    const session1 = await createSession(page.request, token, room.id, problem1.id, {
      titulo: 'Sessão 1',
      descricao: 'Sessão inicial com relatório de mesa.',
      data: '10-04-2026',
    });

    await assignTableSecretary(page.request, token, session1.id, studentApi.userId);
    await uploadSessionAttachment(page.request, studentApi.token, session1.id, {
      fileName: 'relatorio-mesa-s1.pdf',
      category: 'RELATORIO_MESA',
    });
    await uploadSessionAttachment(page.request, token, session1.id, {
      fileName: 'anexo-comum-s1.pdf',
      category: 'ANEXO_SESSAO',
    });

    await page.goto(`/turmas/${room.id}/problemas/${problem1.id}`);
    await page.getByRole('button', { name: /Relatórios de Mesa/i }).click();

    await expect(page).toHaveURL(
      new RegExp(`/turmas/${room.id}/problemas/${problem1.id}/relatorios-mesa$`),
    );
    await expect(page.getByRole('heading', { level: 1, name: 'Relatórios de Mesa' })).toBeVisible();
    await expect(page.getByText(`${problem1.titulo} · ${room.nome}`)).toBeVisible();

    const headings = page.getByRole('heading', { level: 2 });
    await expect(headings).toHaveCount(2);
    await expect(headings.nth(0)).toContainText('Sessão 1');
    await expect(headings.nth(1)).toContainText('Sessão 2');

    const session1Section = page.getByRole('region', { name: /^Sessão 1\b/ });
    await expect(session1Section.getByText('relatorio-mesa-s1.pdf')).toBeVisible();
    await expect(
      session1Section.getByText(new RegExp(`Enviado por ${escapeRegExp(studentApi.firstName)}`)),
    ).toBeVisible();
    await expect(session1Section.getByText('anexo-comum-s1.pdf')).toHaveCount(0);
    await expect(
      session1Section.getByRole('button', { name: 'Baixar relatorio-mesa-s1.pdf' }),
    ).toBeVisible();
    await expect(session1Section.getByRole('link', { name: 'Abrir sessão' })).toHaveAttribute(
      'href',
      `/turmas/${room.id}/problemas/${problem1.id}/sessoes/${session1.id}`,
    );
    await expect(
      session1Section.getByRole('button', { name: 'Excluir relatorio-mesa-s1.pdf' }),
    ).toHaveCount(0);

    const session2Section = page.getByRole('region', { name: /^Sessão 2\b/ });
    await expect(
      session2Section.getByText('Nenhum relatório de mesa anexado nesta sessão.'),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await session1Section.getByRole('button', { name: 'Baixar relatorio-mesa-s1.pdf' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('relatorio-mesa-s1.pdf');
    expect(await download.failure()).toBeNull();

    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page).toHaveURL(new RegExp(`/turmas/${room.id}/problemas/${problem1.id}$`));
  });

  test('aluno acessa relatórios de mesa pelo problema, vê apenas do problema atual e baixa arquivo', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const { room, token } = await createTrackedRoom(page, `Turma Aluno Mesa ${Date.now()}`);
    const codigoSala = await getRoomCode(page.request, token, room.id);
    const studentApi = await loginViaApi(page.request, '20240001@discente.uefs.br');
    await joinRoomByCode(page.request, studentApi.token, codigoSala);

    const problem1 = await createProblem(page.request, token, room.id, {
      titulo: 'Problema 1 - Aluno',
      descricao: 'Primeiro problema.',
      dataInicio: '01-04-2026',
      dataFim: '15-04-2026',
    });
    const problem2 = await createProblem(page.request, token, room.id, {
      titulo: 'Problema 2 - Outro',
      descricao: 'Segundo problema.',
      dataInicio: '16-04-2026',
      dataFim: '30-04-2026',
    });

    const session1 = await createSession(page.request, token, room.id, problem1.id, {
      titulo: 'Sessão 1',
      descricao: 'Sessão do problema 1.',
      data: '10-04-2026',
    });
    const otherSession = await createSession(page.request, token, room.id, problem2.id, {
      titulo: 'Sessão de Outro Problema',
      descricao: 'Sessão do problema 2.',
      data: '20-04-2026',
    });

    await assignTableSecretary(page.request, token, session1.id, studentApi.userId);
    await uploadSessionAttachment(page.request, studentApi.token, session1.id, {
      fileName: 'relatorio-mesa-s1.pdf',
      category: 'RELATORIO_MESA',
    });
    await assignTableSecretary(page.request, token, otherSession.id, studentApi.userId);
    await uploadSessionAttachment(page.request, studentApi.token, otherSession.id, {
      fileName: 'relatorio-mesa-p2.pdf',
      category: 'RELATORIO_MESA',
    });

    await logout(page);
    await loginAsStudent(page);

    await page.goto(`/turmas/${room.id}/problemas/${problem1.id}`);

    await expect(page.getByRole('button', { name: /Relatórios de Mesa/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Relatório Final/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Fórmulas/i })).toHaveCount(0);

    await page.getByRole('button', { name: /Relatórios de Mesa/i }).click();

    await expect(page).toHaveURL(
      new RegExp(`/turmas/${room.id}/problemas/${problem1.id}/relatorios-mesa$`),
    );
    await expect(page.getByRole('heading', { level: 2, name: /^Sessão 1\b/ })).toBeVisible();
    await expect(page.getByText('relatorio-mesa-s1.pdf')).toBeVisible();
    await expect(page.getByText('Sessão de Outro Problema')).toHaveCount(0);
    await expect(page.getByText('relatorio-mesa-p2.pdf')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Excluir/ })).toHaveCount(0);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar relatorio-mesa-s1.pdf' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('relatorio-mesa-s1.pdf');
    expect(await download.failure()).toBeNull();
  });

  test('exibe estado vazio quando o problema não possui sessões', async ({ page }) => {
    await loginAsTeacher(page);
    const { room, token } = await createTrackedRoom(page, `Turma Vazia Mesa ${Date.now()}`);
    const problemEmpty = await createProblem(page.request, token, room.id, {
      titulo: 'Problema Sem Sessões',
      descricao: 'Problema sem sessões.',
      dataInicio: '01-04-2026',
      dataFim: '30-04-2026',
    });

    await page.goto(`/turmas/${room.id}/problemas/${problemEmpty.id}/relatorios-mesa`);

    await expect(page.getByText('Nenhuma sessão cadastrada neste problema.')).toBeVisible();
  });
});
