import { expect, test, type Page } from '@playwright/test';
import {
  createIsolatedRoom,
  loginAsStudent,
  loginAsTeacher,
  logout,
  skipIfBackendUnavailable,
} from './helpers/fullstack';

const VALID_PDF = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n';

async function getToken(page: Page): Promise<string> {
  return page.evaluate(() => {
    const stored = localStorage.getItem('pbl360.session');
    if (!stored) throw new Error('Sessão não encontrada no localStorage.');
    const parsed = JSON.parse(stored) as { token?: string };
    if (!parsed.token) throw new Error('Token não encontrado na sessão.');
    return parsed.token;
  });
}

async function getRoomCode(page: Page, roomId: string): Promise<string> {
  const token = await getToken(page);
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
  const token = await getToken(page);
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
  const token = await getToken(page);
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

async function joinRoomByCode(page: Page, codigoSala: string) {
  const token = await getToken(page);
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

async function openAttachmentsAccordion(page: Page) {
  const section = page.getByRole('region', { name: 'Arquivos do Problema' });
  const trigger = section.getByRole('button', { name: /Arquivos do Problema/i });
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  return section;
}

async function selectFileOnInput(
  page: Page,
  options: { name: string; mimeType: string; content?: string; sizeBytes?: number },
) {
  await page.getByLabel('Arquivo PDF do problema').evaluate((el, fileOpts) => {
    const input = el as HTMLInputElement;
    const payload = fileOpts.sizeBytes
      ? [new Uint8Array(fileOpts.sizeBytes)]
      : [fileOpts.content ?? ''];
    const file = new File(payload, fileOpts.name, { type: fileOpts.mimeType });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, options);
}

test.describe('E2E Full-Stack: arquivos gerais do problema', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('professor valida arquivos, publica PDF, baixa, separa de relatórios de mesa e exclui', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Anexos Prob ${Date.now()}`);
    const problem = await createProblem(page, room.id, {
      titulo: 'Problema 1 - Arquivos Gerais',
      descricao: 'Problema para testar anexos gerais.',
      dataInicio: '01-04-2026',
      dataFim: '30-04-2026',
    });
    await createSession(page, room.id, problem.id, {
      titulo: 'Sessão 1',
      descricao: 'Sessão sem relatório de mesa.',
      data: '10-04-2026',
    });

    await page.goto(`/turmas/${room.id}/problemas/${problem.id}`);

    const section = await openAttachmentsAccordion(page);
    await expect(section.getByText('Nenhum arquivo publicado neste problema.')).toBeVisible();
    await expect(section.getByText('0 arquivos')).toBeVisible();

    await selectFileOnInput(page, {
      name: 'notas.txt',
      mimeType: 'text/plain',
      content: 'conteudo texto',
    });
    await expect(page.getByText('Envie um arquivo PDF.')).toBeVisible();

    await selectFileOnInput(page, {
      name: 'enorme.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 10 * 1024 * 1024 + 1,
    });
    await expect(page.getByText('O arquivo deve ter no máximo 10 MB.')).toBeVisible();

    await selectFileOnInput(page, {
      name: 'roteiro-geral.pdf',
      mimeType: 'application/pdf',
      content: VALID_PDF,
    });
    await expect(page.getByText('Arquivo publicado.')).toBeVisible();
    await expect(section.getByText('roteiro-geral.pdf')).toBeVisible();
    await expect(section.getByText(/Enviado por Carlos/)).toBeVisible();
    await expect(section.getByText('1 arquivo')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await section.getByRole('button', { name: 'Baixar roteiro-geral.pdf' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('roteiro-geral.pdf');
    expect(await download.failure()).toBeNull();

    await page.getByRole('button', { name: /Relatórios de Mesa/i }).click();
    await expect(page).toHaveURL(
      new RegExp(`/turmas/${room.id}/problemas/${problem.id}/relatorios-mesa$`),
    );
    await expect(page.getByText('roteiro-geral.pdf')).toHaveCount(0);
    await expect(page.getByText('Nenhum relatório de mesa anexado nesta sessão.')).toBeVisible();

    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page).toHaveURL(new RegExp(`/turmas/${room.id}/problemas/${problem.id}$`));

    const reopenedSection = await openAttachmentsAccordion(page);
    await reopenedSection.getByRole('button', { name: 'Excluir roteiro-geral.pdf' }).click();
    await reopenedSection.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Arquivo excluído.')).toBeVisible();
    await expect(reopenedSection.getByText('roteiro-geral.pdf')).toHaveCount(0);
    await expect(
      reopenedSection.getByText('Nenhum arquivo publicado neste problema.'),
    ).toBeVisible();
  });

  test('aluno envia próprio arquivo, baixa do professor, exclui apenas o próprio e professor exclui arquivo do aluno', async ({
    page,
  }) => {
    await loginAsTeacher(page);
    const room = await createIsolatedRoom(page, `Turma Anexos Aluno ${Date.now()}`);
    const codigoSala = await getRoomCode(page, room.id);
    const problem = await createProblem(page, room.id, {
      titulo: 'Problema 1 - Permissões Anexos',
      descricao: 'Teste de permissões por papel.',
      dataInicio: '01-04-2026',
      dataFim: '30-04-2026',
    });

    await page.goto(`/turmas/${room.id}/problemas/${problem.id}`);
    const section = await openAttachmentsAccordion(page);
    await expect(section.getByText('Nenhum arquivo publicado neste problema.')).toBeVisible();

    await selectFileOnInput(page, {
      name: 'material-professor.pdf',
      mimeType: 'application/pdf',
      content: VALID_PDF,
    });
    await expect(section.getByText('material-professor.pdf')).toBeVisible();

    await logout(page);
    await loginAsStudent(page);
    await joinRoomByCode(page, codigoSala);

    await page.goto(`/turmas/${room.id}/problemas/${problem.id}`);
    const studentSection = await openAttachmentsAccordion(page);
    await expect(studentSection.getByText('material-professor.pdf')).toBeVisible();
    await expect(
      studentSection.getByRole('button', { name: 'Excluir material-professor.pdf' }),
    ).toHaveCount(0);

    const downloadPromise = page.waitForEvent('download');
    await studentSection.getByRole('button', { name: 'Baixar material-professor.pdf' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('material-professor.pdf');
    expect(await download.failure()).toBeNull();

    await selectFileOnInput(page, {
      name: 'resumo-aluna.pdf',
      mimeType: 'application/pdf',
      content: VALID_PDF,
    });
    await expect(page.getByText('Arquivo publicado.')).toBeVisible();
    await expect(
      studentSection.getByRole('button', { name: 'Excluir resumo-aluna.pdf' }),
    ).toBeVisible();

    await studentSection.getByRole('button', { name: 'Excluir resumo-aluna.pdf' }).click();
    await studentSection.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Arquivo excluído.')).toBeVisible();
    await expect(studentSection.getByText('resumo-aluna.pdf')).toHaveCount(0);
    await expect(studentSection.getByText('material-professor.pdf')).toBeVisible();

    await selectFileOnInput(page, {
      name: 'anotacoes-aluna.pdf',
      mimeType: 'application/pdf',
      content: VALID_PDF,
    });
    await expect(studentSection.getByText('anotacoes-aluna.pdf')).toBeVisible();
    await logout(page);

    await loginAsTeacher(page);
    await page.goto(`/turmas/${room.id}/problemas/${problem.id}`);
    const teacherSection = await openAttachmentsAccordion(page);
    await expect(teacherSection.getByText('anotacoes-aluna.pdf')).toBeVisible();
    await teacherSection.getByRole('button', { name: 'Excluir anotacoes-aluna.pdf' }).click();
    await teacherSection.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Arquivo excluído.')).toBeVisible();
    await expect(teacherSection.getByText('anotacoes-aluna.pdf')).toHaveCount(0);
  });
});
