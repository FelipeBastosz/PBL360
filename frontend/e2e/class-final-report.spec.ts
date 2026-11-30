import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedShell } from './helpers/terms';

const TUTOR_SESSION = {
  token: 'mock-jwt-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-1',
    nome: 'Carlos Silva',
    email: 'carlos@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const REPORT_PAYLOAD = {
  sala: {
    id: 'room-1',
    nome: 'Engenharia de Software - Turma A',
    codigoDisciplina: 'EXA801',
    semestre: '2026.2',
  },
  problemas: [
    { id: 'p1', titulo: 'Problema 1', ordem: 1 },
    { id: 'p2', titulo: 'Problema 2', ordem: 2 },
  ],
  alunos: [
    {
      id: 'st-1',
      nome: 'Ana Souza',
      matricula: '20240001',
      mediaGeral: 8.5,
      isParcial: false,
      notasProblemas: [
        { problemaId: 'p1', notaFinal: 8.0 },
        { problemaId: 'p2', notaFinal: 9.0 },
      ],
    },
    {
      id: 'st-2',
      nome: 'Bruno Lima',
      matricula: '20240002',
      mediaGeral: 7.5,
      isParcial: true,
      notasProblemas: [
        { problemaId: 'p1', notaFinal: 7.5 },
        { problemaId: 'p2', notaFinal: null },
      ],
    },
  ],
};

async function setupTutor(page: Page) {
  await page.addInitScript((session) => {
    localStorage.setItem('pbl360.session', JSON.stringify(session));
  }, TUTOR_SESSION);
  await mockAuthenticatedShell(page);
}

test.describe('Class Final Report Page', () => {
  test('displays consolidated grades and toggles student name anonymization', async ({ page }) => {
    await setupTutor(page);
    await page.route('**/api/salas/room-1/relatorio-final', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(REPORT_PAYLOAD),
      }),
    );

    await page.goto('/turmas/room-1/relatorio-final');

    await expect(page.getByText('Ana Souza')).toBeVisible();
    await expect(page.getByText('Bruno Lima')).toBeVisible();
    await expect(page.getByText('8,5')).toBeVisible();

    const toggle = page.getByRole('switch', { name: 'Ocultar nomes' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText('Ana Souza')).toHaveCount(0);
    await expect(page.getByText('20240001')).toBeVisible();
    await expect(page.getByText('20240002')).toBeVisible();

    await toggle.click();
    await expect(page.getByText('Ana Souza')).toBeVisible();
  });

  test('configures and triggers PDF (anonymized) and Excel exports', async ({ page }) => {
    await setupTutor(page);
    const exportQueries: Array<{ formato: string | null; ocultarNomes: string | null }> = [];

    await page.route('**/api/salas/room-1/relatorio-final', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(REPORT_PAYLOAD),
      }),
    );

    await page.route('**/api/salas/room-1/relatorio-final/exportacao**', (route) => {
      const url = new URL(route.request().url());
      exportQueries.push({
        formato: url.searchParams.get('formato'),
        ocultarNomes: url.searchParams.get('ocultarNomes'),
      });
      return route.fulfill({
        status: 200,
        contentType: 'application/octet-stream',
        body: Buffer.from('mock-report-bytes'),
      });
    });

    await page.goto('/turmas/room-1/relatorio-final');

    await page.getByRole('button', { name: 'Exportar em PDF' }).click();
    const pdfDialog = page.getByRole('dialog');
    await expect(pdfDialog).toBeVisible();
    await pdfDialog.getByRole('radio', { name: 'Apenas Matrícula' }).click();
    const pdfDownload = page.waitForEvent('download');
    await pdfDialog.getByRole('button', { name: 'Confirmar Exportação' }).click();
    await pdfDownload;

    await page.getByRole('button', { name: 'Exportar em Excel' }).click();
    const excelDialog = page.getByRole('dialog');
    await expect(excelDialog).toBeVisible();
    await excelDialog.getByRole('radio', { name: 'Nome e Matrícula' }).click();
    const excelDownload = page.waitForEvent('download');
    await excelDialog.getByRole('button', { name: 'Confirmar Exportação' }).click();
    await excelDownload;

    expect(exportQueries).toEqual([
      { formato: 'PDF', ocultarNomes: 'true' },
      { formato: 'XLSX', ocultarNomes: 'false' },
    ]);
  });

  test('renders empty states when class has no problems or no students', async ({ page }) => {
    await setupTutor(page);

    let mode: 'no-problems' | 'no-students' = 'no-problems';
    await page.route('**/api/salas/room-1/relatorio-final', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sala: REPORT_PAYLOAD.sala,
          problemas: mode === 'no-problems' ? [] : REPORT_PAYLOAD.problemas,
          alunos: [],
        }),
      }),
    );

    await page.goto('/turmas/room-1/relatorio-final');
    await expect(page.getByText('Nenhum problema registrado nesta turma.')).toBeVisible();

    mode = 'no-students';
    await page.reload();
    await expect(page.getByText('Não há alunos vinculados a esta turma.')).toBeVisible();
  });

  test('displays forbidden message on 403 and recovers from 500 via retry', async ({ page }) => {
    await setupTutor(page);

    let responseMode: '403' | '500' | '200' = '403';
    await page.route('**/api/salas/room-1/relatorio-final', (route) => {
      if (responseMode === '403') {
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 403, message: 'Acesso negado.' }),
        });
      }
      if (responseMode === '500') {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 500, message: 'Erro interno.' }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(REPORT_PAYLOAD),
      });
    });

    await page.goto('/turmas/room-1/relatorio-final');
    await expect(
      page.getByText('Você não possui permissão para acessar o relatório final desta turma.'),
    ).toBeVisible();

    responseMode = '500';
    await page.reload();
    await expect(
      page.getByText('Ocorreu um erro inesperado no servidor. Tente novamente em instantes.'),
    ).toBeVisible();

    responseMode = '200';
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('Ana Souza')).toBeVisible();
  });
});
