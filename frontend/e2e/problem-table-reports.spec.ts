import { expect, test, type Page } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsStudent,
  loginAsTeacher,
  logout,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

async function getAuthHeaders(page: Page) {
  const token = await page.evaluate(() => {
    const stored = localStorage.getItem('pbl360.session');
    if (!stored) throw new Error('Sessão não encontrada no localStorage.');
    const parsed = JSON.parse(stored) as { token?: string };
    if (!parsed.token) throw new Error('Token não encontrado na sessão.');
    return parsed.token;
  });
  return token;
}

async function getRoomCode(page: Page, roomId: string): Promise<string> {
  const token = await getAuthHeaders(page);
  return page.evaluate(
    async ({ id, authToken }) => {
      const res = await fetch(`/api/salas/${id}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) throw new Error(`Falha ao consultar sala: HTTP ${res.status}`);
      const body = (await res.json()) as { codigoSala: string };
      return body.codigoSala;
    },
    { id: roomId, authToken: token },
  );
}

async function createProblem(
  page: Page,
  roomId: string,
  payload: { titulo: string; descricao: string; dataInicio: string; dataFim: string },
): Promise<{ id: string; titulo: string }> {
  const token = await getAuthHeaders(page);
  return page.evaluate(
    async ({ id, body, authToken }) => {
      const res = await fetch(`/api/salas/${id}/problemas`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Falha ao criar problema: HTTP ${res.status}`);
      return (await res.json()) as { id: string; titulo: string };
    },
    { id: roomId, body: payload, authToken: token },
  );
}

async function createSession(
  page: Page,
  roomId: string,
  problemId: string,
  payload: { titulo: string; descricao: string; data: string },
): Promise<{ id: string; titulo: string }> {
  const token = await getAuthHeaders(page);
  return page.evaluate(
    async ({ rId, pId, body, authToken }) => {
      const res = await fetch(`/api/salas/${rId}/problemas/${pId}/sessoes`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Falha ao criar sessão: HTTP ${res.status}`);
      return (await res.json()) as { id: string; titulo: string };
    },
    { rId: roomId, pId: problemId, body: payload, authToken: token },
  );
}

async function uploadSessionAttachment(
  page: Page,
  sessionId: string,
  payload: { fileName: string; category: 'RELATORIO_MESA' | 'ANEXO_SESSAO' },
) {
  const token = await getAuthHeaders(page);
  return page.evaluate(
    async ({ sId, fileName, category, authToken }) => {
      const pdfBytes = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n';
      const form = new FormData();
      form.append('arquivo', new File([pdfBytes], fileName, { type: 'application/pdf' }));
      form.append('categoria', category);

      const res = await fetch(`/api/sessoes/${sId}/anexos`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: form,
      });
      if (!res.ok) throw new Error(`Falha ao enviar anexo: HTTP ${res.status}`);
      return (await res.json()) as { id: string; nomeArquivo: string };
    },
    { sId: sessionId, fileName: payload.fileName, category: payload.category, authToken: token },
  );
}

async function joinRoomByCode(page: Page, codigoSala: string) {
  const token = await getAuthHeaders(page);
  await page.evaluate(
    async ({ code, authToken }) => {
      const res = await fetch('/api/salas/ingressar/codigo', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ codigoSala: code }),
      });
      if (!res.ok) throw new Error(`Falha ao ingressar na turma: HTTP ${res.status}`);
    },
    { code: codigoSala, authToken: token },
  );
}

test.describe('E2E Full-Stack: relatórios de mesa por problema', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('professor acessa pelo problema, vê sessões em ordem cronológica, baixa relatório e volta', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Relatórios Mesa ${Date.now()}`);
    const problem1 = await createProblem(page, room.id, {
      titulo: 'Problema 1 - Relatórios de Mesa',
      descricao: 'Problema para teste E2E de relatórios de mesa.',
      dataInicio: '01-04-2026',
      dataFim: '30-04-2026',
    });

    await createSession(page, room.id, problem1.id, {
      titulo: 'Sessão 2',
      descricao: 'Sessão posterior sem relatório.',
      data: '17-04-2026',
    });
    const session1 = await createSession(page, room.id, problem1.id, {
      titulo: 'Sessão 1',
      descricao: 'Sessão inicial com relatório de mesa.',
      data: '10-04-2026',
    });

    await uploadSessionAttachment(page, session1.id, {
      fileName: 'relatorio-mesa-s1.pdf',
      category: 'RELATORIO_MESA',
    });
    await uploadSessionAttachment(page, session1.id, {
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

    const session1Section = page.locator('section', { hasText: 'Sessão 1' });
    await expect(session1Section.getByText('relatorio-mesa-s1.pdf')).toBeVisible();
    await expect(session1Section.getByText(/Enviado por Carlos/)).toBeVisible();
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

    const session2Section = page.locator('section', { hasText: 'Sessão 2' });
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
    const room = await createIsolatedRoom(page, `Turma Aluno Mesa ${Date.now()}`);
    const codigoSala = await getRoomCode(page, room.id);

    const problem1 = await createProblem(page, room.id, {
      titulo: 'Problema 1 - Aluno',
      descricao: 'Primeiro problema.',
      dataInicio: '01-04-2026',
      dataFim: '15-04-2026',
    });
    const problem2 = await createProblem(page, room.id, {
      titulo: 'Problema 2 - Outro',
      descricao: 'Segundo problema.',
      dataInicio: '16-04-2026',
      dataFim: '30-04-2026',
    });

    const session1 = await createSession(page, room.id, problem1.id, {
      titulo: 'Sessão 1',
      descricao: 'Sessão do problema 1.',
      data: '10-04-2026',
    });
    const otherSession = await createSession(page, room.id, problem2.id, {
      titulo: 'Sessão de Outro Problema',
      descricao: 'Sessão do problema 2.',
      data: '20-04-2026',
    });

    await uploadSessionAttachment(page, session1.id, {
      fileName: 'relatorio-mesa-s1.pdf',
      category: 'RELATORIO_MESA',
    });
    await uploadSessionAttachment(page, otherSession.id, {
      fileName: 'relatorio-mesa-p2.pdf',
      category: 'RELATORIO_MESA',
    });

    await logout(page);
    await loginAsStudent(page);
    await joinRoomByCode(page, codigoSala);

    await page.goto(`/turmas/${room.id}/problemas/${problem1.id}`);

    await expect(page.getByRole('button', { name: /Relatórios de Mesa/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Relatório Final/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Fórmulas/i })).toHaveCount(0);

    await page.getByRole('button', { name: /Relatórios de Mesa/i }).click();

    await expect(page).toHaveURL(
      new RegExp(`/turmas/${room.id}/problemas/${problem1.id}/relatorios-mesa$`),
    );
    await expect(page.getByRole('heading', { level: 2, name: /Sessão 1/ })).toBeVisible();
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
    const room = await createIsolatedRoom(page, `Turma Vazia Mesa ${Date.now()}`);
    const problemEmpty = await createProblem(page, room.id, {
      titulo: 'Problema Sem Sessões',
      descricao: 'Problema sem sessões.',
      dataInicio: '01-04-2026',
      dataFim: '30-04-2026',
    });

    await page.goto(`/turmas/${room.id}/problemas/${problemEmpty.id}/relatorios-mesa`);

    await expect(page.getByText('Nenhuma sessão cadastrada neste problema.')).toBeVisible();
  });
});
