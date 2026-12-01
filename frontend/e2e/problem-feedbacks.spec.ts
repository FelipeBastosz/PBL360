import { expect, test } from '@playwright/test';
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

test.describe.configure({ mode: 'serial' });

test.describe('Problem feedback scores (Full-Stack E2E)', () => {
  const suffix = Date.now();
  let carlos: AuthSession;
  let ana: AuthSession;
  let room: CreatedRoom;
  let problem: CreatedResource;
  let session1: CreatedResource;
  let criteria: Array<{ id: string }>;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
    ana = await signInViaApi('20240001@discente.uefs.br');

    room = await apiRequest<CreatedRoom>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Problem Feedbacks ${suffix}`,
        codigoDisciplina: 'MED101',
        semestre: '2026.2',
      }),
    });

    await apiRequest(ana.token, '/salas/ingressar/codigo', {
      method: 'POST',
      body: JSON.stringify({ codigoSala: room.codigoSala }),
    });

    problem = await apiRequest<CreatedResource>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: `Problema 1 - Dor Torácica ${suffix}`,
        descricao: 'Estudo de caso para feedbacks do problema.',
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
          titulo: 'Sessão 1',
          descricao: 'Abertura do caso.',
          data: '05-08-2026',
        }),
      },
    );

    await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: 'Sessão 2',
          descricao: 'Fechamento do caso.',
          data: '12-08-2026',
        }),
      },
    );

    await apiRequest(carlos.token, `/sessoes/${session1.id}/chamada`, {
      method: 'PUT',
      body: JSON.stringify({
        registros: [{ alunoId: ana.usuario.id, status: 'PRESENTE', lugar: 1, justificativa: null }],
      }),
    });

    const evalData = await apiRequest<{ criterios: Array<{ id: string }> }>(
      carlos.token,
      `/sessoes/${session1.id}/avaliacoes/${ana.usuario.id}`,
    );
    criteria = evalData.criterios;
  });

  test.afterAll(async () => {
    if (!carlos || !room) return;
    try {
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' });
    } catch {
      // ignore cleanup failures
    }
  });

  test('hides general feedback when not registered and shows empty-text notice when grade has no textual feedback', async ({
    page,
  }) => {
    await apiRequest(carlos.token, `/sessoes/${session1.id}/avaliacoes/${ana.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: criteria.map((c) => ({ criterioId: c.id, nota: 8.5 })),
        enviar: true,
      }),
    });
    await apiRequest(carlos.token, `/sessoes/${session1.id}/alunos/${ana.usuario.id}/feedback`, {
      method: 'PUT',
      body: JSON.stringify({ texto: '' }),
    });

    await applySession(page, ana);

    // 1. Session Feedback page shows grade + discreet empty-text notice
    await page.goto(`/turmas/${room.id}/problemas/${problem.id}/sessoes/${session1.id}/feedback`);
    await expect(page.getByRole('heading', { name: 'INDIVIDUAL' })).toBeVisible();
    await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 8,5');
    await expect(
      page.getByText('Nenhum feedback textual registrado para esta sessão.'),
    ).toBeVisible();

    // 2. Problem Feedbacks page shows grade + notice for evaluated session and empty state for session 2
    await page.goto(`/turmas/${room.id}/problemas/${problem.id}/feedbacks`);
    await expect(page.getByRole('heading', { name: 'Geral da Turma' })).toHaveCount(0);
    await expect(page.getByTestId('feedback-nota-final')).toHaveText('Nota final 8,5');
    await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 8,5');
    await expect(
      page.getByText('Nenhum feedback textual registrado para esta sessão.'),
    ).toBeVisible();
    await expect(page.getByText('Feedback ainda não disponível para esta sessão.')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
  });

  test('allows student to open problem feedbacks from problem page, view general and session feedback read-only, and return via Voltar', async ({
    page,
  }) => {
    await apiRequest(carlos.token, `/salas/${room.id}/problemas/${problem.id}/feedbacks/geral`, {
      method: 'PUT',
      body: JSON.stringify({
        texto: 'Excelente colaboração da turma no fechamento do problema.',
      }),
    });
    await apiRequest(carlos.token, `/sessoes/${session1.id}/avaliacoes/${ana.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: criteria.map((c) => ({ criterioId: c.id, nota: 9.0 })),
        enviar: true,
        justificativa: 'Revisão da avaliação após discussão final da sessão.',
      }),
    });
    await apiRequest(carlos.token, `/sessoes/${session1.id}/alunos/${ana.usuario.id}/feedback`, {
      method: 'PUT',
      body: JSON.stringify({ texto: 'Ótima argumentação na abertura do caso.' }),
    });

    let myFeedbacksRequestCount = 0;
    page.on('request', (req) => {
      if (req.url().includes(`/problemas/${problem.id}/meus-feedbacks`)) {
        myFeedbacksRequestCount++;
      }
    });

    await applySession(page, ana);
    await page.goto(`/turmas/${room.id}/problemas/${problem.id}`);

    await expect(page.getByText(`Problema 1 - Dor Torácica ${suffix}`)).toBeVisible();
    await expect(page.getByRole('button', { name: /Notas e Feedbacks/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Relatórios de Mesa/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Feedback Geral/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Relatório Final/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Fórmulas/i })).toHaveCount(0);
    await expect(page.getByLabel(/Comentário Geral/i)).toHaveCount(0);
    expect(myFeedbacksRequestCount).toBe(0);

    await page.getByRole('button', { name: /Notas e Feedbacks/i }).click();
    await expect(page).toHaveURL(
      new RegExp(`/turmas/${room.id}/problemas/${problem.id}/feedbacks$`),
    );
    await expect(page.getByTestId('feedback-nota-final')).toHaveText('Nota final 9,0');
    await expect(page.getByRole('heading', { name: 'Geral da Turma' })).toBeVisible();
    await expect(
      page.getByText('Excelente colaboração da turma no fechamento do problema.'),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Por Sessão' })).toBeVisible();
    await expect(page.getByText('Ótima argumentação na abertura do caso.')).toBeVisible();
    await expect(page.getByTestId('feedback-nota')).toHaveText('Nota 9,0');
    await expect(page.getByRole('heading', { name: 'Feedback Individual' })).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Salvar|Editar/i })).toHaveCount(0);

    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page).toHaveURL(new RegExp(`/turmas/${room.id}/problemas/${problem.id}$`));
  });
});
