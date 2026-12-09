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
  codigoSala: string;
}

interface CreatedResource {
  id: string;
}

interface FeedbackTemplate {
  id: string;
  titulo: string;
  texto: string;
}

async function readStreamToBuffer(stream: AsyncIterable<Uint8Array | string>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  const encoder = new TextEncoder();
  let totalLength = 0;
  for await (const chunk of stream) {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    chunks.push(bytes);
    totalLength += bytes.length;
  }
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

test.describe.configure({ mode: 'serial' });

test.describe('Professor Flows - Problem Grades & Reports (Full-Stack E2E)', () => {
  const suffix = Date.now();
  const problemTitle = `Problema 1 - Dor Torácica ${suffix}`;
  let carlos: AuthSession;
  let ana: AuthSession;
  let joao: AuthSession;
  let room: CreatedRoom;
  let problem: CreatedResource;
  let session1: CreatedResource;
  let session2: CreatedResource;
  let templates: FeedbackTemplate[];
  let problemUrl: string;
  let gradesUrl: string;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
    ana = await signInViaApi('20240001@discente.uefs.br');
    joao = await signInViaApi('20240002@discente.uefs.br');

    room = await apiRequest<CreatedRoom>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Grades Reports ${suffix}`,
        codigoDisciplina: 'MED101',
        semestre: '2026.2',
      }),
    });

    await apiRequest(ana.token, '/salas/ingressar/codigo', {
      method: 'POST',
      body: JSON.stringify({ codigoSala: room.codigoSala }),
    });
    await apiRequest(joao.token, '/salas/ingressar/codigo', {
      method: 'POST',
      body: JSON.stringify({ codigoSala: room.codigoSala }),
    });

    problem = await apiRequest<CreatedResource>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: problemTitle,
        descricao: 'Estudo de caso sobre síndrome coronariana aguda.',
        dataInicio: '01-08-2026',
        dataFim: '15-08-2026',
      }),
    });

    session1 = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Abertura',
          descricao: 'Abertura do problema.',
          data: '02-08-2026',
        }),
      },
    );

    session2 = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Fechamento',
          descricao: 'Fechamento do problema.',
          data: '10-08-2026',
        }),
      },
    );

    // Record attendance and submit real grades: Ana (8.5, 9.0 -> 8.8), João (7.0, pending -> 7.0)
    await apiRequest(carlos.token, `/sessoes/${session1.id}/chamada`, {
      method: 'PUT',
      body: JSON.stringify({
        registros: [
          { alunoId: ana.usuario.id, status: 'PRESENTE', lugar: 1, justificativa: null },
          { alunoId: joao.usuario.id, status: 'PRESENTE', lugar: 2, justificativa: null },
        ],
      }),
    });
    await apiRequest(carlos.token, `/sessoes/${session2.id}/chamada`, {
      method: 'PUT',
      body: JSON.stringify({
        registros: [
          { alunoId: ana.usuario.id, status: 'PRESENTE', lugar: 1, justificativa: null },
          { alunoId: joao.usuario.id, status: 'PRESENTE', lugar: 2, justificativa: null },
        ],
      }),
    });

    const evalData1 = await apiRequest<{ criterios: Array<{ id: string }> }>(
      carlos.token,
      `/sessoes/${session1.id}/avaliacoes/${ana.usuario.id}`,
    );
    await apiRequest(carlos.token, `/sessoes/${session1.id}/avaliacoes/${ana.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: evalData1.criterios.map((c) => ({ criterioId: c.id, nota: 8.5 })),
        enviar: true,
      }),
    });
    await apiRequest(carlos.token, `/sessoes/${session1.id}/avaliacoes/${joao.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: evalData1.criterios.map((c) => ({ criterioId: c.id, nota: 7.0 })),
        enviar: true,
      }),
    });

    const evalData2 = await apiRequest<{ criterios: Array<{ id: string }> }>(
      carlos.token,
      `/sessoes/${session2.id}/avaliacoes/${ana.usuario.id}`,
    );
    await apiRequest(carlos.token, `/sessoes/${session2.id}/avaliacoes/${ana.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: evalData2.criterios.map((c) => ({ criterioId: c.id, nota: 9.0 })),
        enviar: true,
      }),
    });

    templates = await apiRequest<FeedbackTemplate[]>(carlos.token, '/modelos-feedback');
    expect(templates.length).toBeGreaterThan(0);

    problemUrl = `/turmas/${room.id}/problemas/${problem.id}`;
    gradesUrl = `${problemUrl}/notas`;
  });

  test.afterAll(async () => {
    if (!carlos || !room) return;
    try {
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' });
    } catch {
      // ignore cleanup failures
    }
  });

  test.beforeEach(async ({ page }) => {
    await applySession(page, carlos);
  });

  test('navigates from problem hub to grades report and toggles student name privacy', async ({
    page,
  }) => {
    await page.goto(problemUrl);

    const reportCard = page.getByRole('button', { name: /Relatório Final/i });
    await expect(reportCard).toBeVisible();
    await reportCard.click();

    await expect(page).toHaveURL(new RegExp(gradesUrl));
    await expect(page.getByText(problemTitle)).toBeVisible();
    await expect(page.getByText('Média da turma')).toBeVisible();
    await expect(page.getByText('Ana Souza')).toBeVisible();
    await expect(page.getByText('João Silva')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'ALUNO' })).toBeVisible();

    const toggle = page.getByRole('switch', { name: 'Ocultar nomes' });
    await toggle.click();

    await expect(page.getByRole('columnheader', { name: 'MATRÍCULA' })).toBeVisible();
    await expect(page.getByText('20240001')).toBeVisible();
    await expect(page.getByText('20240002')).toBeVisible();
    await expect(page.getByText('Ana Souza')).not.toBeVisible();

    await toggle.click();
    await expect(page.getByText('Ana Souza')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'ALUNO' })).toBeVisible();
  });

  test('creates, edits, cancels, persists, and clears general feedback on problem page', async ({
    page,
  }) => {
    await page.goto(problemUrl);

    const feedbackCard = page.getByRole('button', { name: /Feedback Geral/i });
    await feedbackCard.click();

    const dialog = page.getByRole('dialog', { name: 'Feedback Geral da Turma' });
    await expect(dialog).toBeVisible();

    const textarea = dialog.getByLabel(/Comentário Geral/i);
    await textarea.fill('Excelente raciocínio clínico demonstrado por toda a turma.');
    await expect(dialog.getByText('58 / 2000')).toBeVisible();
    await dialog.getByRole('button', { name: 'Salvar' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('Feedback geral salvo com sucesso!')).toBeVisible();

    // Cancel discards unsaved changes
    await feedbackCard.click();
    await textarea.fill('Alteração que será descartada ao cancelar.');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).not.toBeVisible();

    // Edit existing feedback and reload
    await feedbackCard.click();
    await expect(textarea).toHaveValue(
      'Excelente raciocínio clínico demonstrado por toda a turma.',
    );
    await textarea.fill('Evolução consistente da turma no fechamento do problema.');
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog).not.toBeVisible();

    await page.reload();
    await expect(page.getByText('Feedback registrado')).toBeVisible();

    // Verify read-only display on Final Report
    await page.getByRole('button', { name: /Relatório Final/i }).click();
    await expect(page).toHaveURL(new RegExp(gradesUrl));
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Feedback Geral da Turma' })).toBeVisible();
    await expect(
      page.getByText('Evolução consistente da turma no fechamento do problema.'),
    ).toBeVisible();

    // Clear general feedback and confirm removal on reload
    await page.goto(problemUrl);
    await page.getByRole('button', { name: /Feedback Geral/i }).click();
    await textarea.fill('');
    await expect(dialog.getByText('0 / 2000')).toBeVisible();
    await dialog.getByRole('button', { name: 'Salvar' }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('Feedback geral removido com sucesso!')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Parecer geral da turma')).toBeVisible();
  });

  test('submits, uses template, edits, and clears student feedback in grades modal via real API', async ({
    page,
  }) => {
    const template = templates[0];
    await page.goto(gradesUrl);

    const gradeCell = page.getByRole('button', { name: /Ana Souza.*Abertura/i });
    await expect(gradeCell).toBeVisible();
    await gradeCell.click();

    const dialog = page.getByRole('dialog', { name: /Feedback - Abertura/i });
    await expect(dialog).toBeVisible();

    const commentField = dialog.getByLabel('Comentário de Feedback');
    await commentField.fill('Observação inicial do tutor.');

    // Cancel template selection via Cancelar and Escape without closing parent modal
    await dialog.getByRole('button', { name: /Usar modelo/i }).click();
    const templateDialog = page.getByRole('dialog', { name: 'Modelos de feedback' });
    await expect(templateDialog).toBeVisible();
    await templateDialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(templateDialog).not.toBeVisible();
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /Usar modelo/i }).click();
    await expect(templateDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(templateDialog).not.toBeVisible();
    await expect(dialog).toBeVisible();

    // Select real template, concatenate, and save
    await dialog.getByRole('button', { name: /Usar modelo/i }).click();
    await templateDialog.getByRole('button', { name: new RegExp(template.titulo, 'i') }).click();
    await expect(templateDialog).not.toBeVisible();
    await expect(commentField).toHaveValue(`Observação inicial do tutor.\n\n${template.texto}`);

    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog).not.toBeVisible();

    // Reopen and clear comment while keeping grade intact
    await gradeCell.click();
    await expect(commentField).toHaveValue(`Observação inicial do tutor.\n\n${template.texto}`);
    await commentField.fill('');
    await expect(dialog.getByText('0 / 2000')).toBeVisible();
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('table').getByText('8,5')).toBeVisible();
  });

  test('exports real PDF and Excel reports (standard and anonymized) and allows canceling modal', async ({
    page,
  }) => {
    await page.goto(gradesUrl);

    const pdfBtn = page.getByRole('button', { name: 'Exportar em PDF' });
    const excelBtn = page.getByRole('button', { name: 'Exportar em Excel' });
    await expect(pdfBtn).toBeEnabled();
    await expect(excelBtn).toBeEnabled();

    // Cancel via Cancelar & Escape
    await pdfBtn.click();
    const pdfModal = page.getByRole('dialog', { name: /Exportar em PDF/i });
    await expect(pdfModal).toBeVisible();
    await pdfModal.getByRole('button', { name: 'Cancelar' }).click();
    await expect(pdfModal).not.toBeVisible();

    await excelBtn.click();
    const excelModal = page.getByRole('dialog', { name: /Exportar em XLSX/i });
    await expect(excelModal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(excelModal).not.toBeVisible();

    // 1. Export real PDF (default: Nome e Matrícula)
    await pdfBtn.click();
    await expect(pdfModal.getByRole('radio', { name: 'Nome e Matrícula' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      pdfModal.getByRole('button', { name: 'Confirmar Exportação' }).click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/i);
    const pdfBuffer = await readStreamToBuffer((await pdfDownload.createReadStream())!);
    expect(new TextDecoder('latin1').decode(pdfBuffer.slice(0, 10))).toContain('%PDF-');

    // 2. Export real anonymized PDF (Apenas Matrícula + switches off)
    await pdfBtn.click();
    await pdfModal.getByRole('radio', { name: 'Apenas Matrícula' }).click();
    await pdfModal.getByRole('switch', { name: 'Feedbacks' }).click();
    await pdfModal.getByRole('switch', { name: 'Pendências de avaliação' }).click();
    await pdfModal.getByRole('switch', { name: 'Marcações das sessões' }).click();
    const [anonPdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      pdfModal.getByRole('button', { name: 'Confirmar Exportação' }).click(),
    ]);
    const anonBuffer = await readStreamToBuffer((await anonPdfDownload.createReadStream())!);
    expect(new TextDecoder('latin1').decode(anonBuffer.slice(0, 10))).toContain('%PDF-');

    // 3. Export real Excel report (Apenas Matrícula)
    await excelBtn.click();
    await excelModal.getByRole('radio', { name: 'Apenas Matrícula' }).click();
    await excelModal.getByRole('switch', { name: 'Feedbacks' }).click();
    const [excelDownload] = await Promise.all([
      page.waitForEvent('download'),
      excelModal.getByRole('button', { name: 'Confirmar Exportação' }).click(),
    ]);
    expect(excelDownload.suggestedFilename()).toMatch(/\.xlsx$/i);
    const xlsxBuffer = await readStreamToBuffer((await excelDownload.createReadStream())!);
    expect(xlsxBuffer.length).toBeGreaterThan(100);
  });

  test('shows error banner when problem grades API returns 500', async ({ page }) => {
    // Force 500 ONLY on /notas to test error banner UI
    await page.route(`**/api/salas/${room.id}/problemas/${problem.id}/notas`, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Erro interno ao carregar notas.' }),
      });
    });

    await page.goto(gradesUrl);

    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('Ocorreu um erro inesperado no servidor');
  });
});
