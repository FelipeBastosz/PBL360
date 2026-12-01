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

interface PokerRoundResponse {
  rodadaId: string;
}

test.describe.configure({ mode: 'serial' });

test.describe('Planning poker grades (Full-Stack E2E)', () => {
  const suffix = Date.now();
  let carlos: AuthSession;
  let ana: AuthSession;
  let joao: AuthSession;
  let room: CreatedRoom;
  let problem: CreatedResource;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
    ana = await signInViaApi('20240001@discente.uefs.br');
    joao = await signInViaApi('20240002@discente.uefs.br');

    room = await apiRequest<CreatedRoom>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Poker Grades ${suffix}`,
        codigoDisciplina: 'EXA801',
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
        titulo: `E2E Poker Problema ${suffix}`,
        descricao: 'Problema para testes de Planning Poker.',
        dataInicio: '01-08-2026',
        dataFim: '15-08-2026',
      }),
    });
  });

  test.afterAll(async () => {
    if (!carlos || !room) return;
    try {
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' });
    } catch {
      // ignore cleanup failures
    }
  });

  async function createSessionWithPoker(title: string) {
    const session = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: title,
          descricao: 'Sessão de Planning Poker.',
          data: '05-08-2026',
        }),
      },
    );

    await apiRequest(carlos.token, `/sessoes/${session.id}/chamada`, {
      method: 'PUT',
      body: JSON.stringify({
        registros: [
          { alunoId: ana.usuario.id, status: 'PRESENTE', lugar: 1, justificativa: null },
          { alunoId: joao.usuario.id, status: 'PRESENTE', lugar: 2, justificativa: null },
        ],
      }),
    });

    await apiRequest(carlos.token, `/sessoes/${session.id}/poker`, {
      method: 'POST',
      body: JSON.stringify({ anonimo: false, ordem: 'SEQUENCIAL' }),
    });

    const round = await apiRequest<PokerRoundResponse>(
      carlos.token,
      `/sessoes/${session.id}/poker/rodadas`,
      {
        method: 'POST',
        body: JSON.stringify({ alunoId: ana.usuario.id }),
      },
    );

    return {
      sessionId: session.id,
      roundId: round.rodadaId,
      sessionPath: `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session.id}`,
    };
  }

  test('tutor adjusts the grade with a mandatory justification using one decimal place', async ({
    page,
  }) => {
    const { sessionId, roundId, sessionPath } = await createSessionWithPoker(
      `Poker Reajuste ${suffix}`,
    );

    await apiRequest(joao.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/voto`, {
      method: 'PUT',
      body: JSON.stringify({ nota: 8.5 }),
    });
    await apiRequest(carlos.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/revelar`, {
      method: 'POST',
    });

    await applySession(page, carlos);
    await page.goto(`${sessionPath}/planning-poker`);

    await expect(page.getByText('8,5').first()).toBeVisible();
    await page.getByRole('button', { name: 'Reajustar nota' }).click();
    await expect(page.getByRole('textbox', { name: 'Nova nota' })).toHaveValue('8,5');
    await page.getByRole('button', { name: 'Aumentar nota' }).click();
    await page.getByRole('button', { name: 'Salvar nota ajustada' }).click();
    await expect(page.getByText('Mínimo de 10 caracteres.')).toBeVisible();

    await page.getByPlaceholder('Motivo do ajuste da nota...').fill('Conduziu a síntese do grupo.');
    await page.getByRole('button', { name: 'Salvar nota ajustada' }).click();

    await expect(page.getByText('Nota reajustada.')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Mesa tutorial' }).getByText('8,6')).toBeVisible();
    await expect(page.getByText('1 de 2 avaliados')).toBeVisible();
  });

  test('evaluations list shows the planning poker grade in real time as soon as the tutor decides', async ({
    page,
  }) => {
    const { sessionId, roundId, sessionPath } = await createSessionWithPoker(
      `Poker Tempo Real ${suffix}`,
    );

    await apiRequest(joao.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/voto`, {
      method: 'PUT',
      body: JSON.stringify({ nota: 8.8 }),
    });
    await apiRequest(carlos.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/revelar`, {
      method: 'POST',
    });

    await applySession(page, carlos);
    const wsReady = page.waitForEvent('websocket', (ws) => ws.url().includes('/socket.io/'));
    await page.goto(`${sessionPath}/avaliar`);
    await wsReady;

    const anaCard = page
      .getByRole('heading', { level: 3, name: 'Ana Souza' })
      .locator('..')
      .locator('..');
    await expect(anaCard).toBeVisible();
    await expect(anaCard).toContainText('Pendente');

    await apiRequest(carlos.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/decisao`, {
      method: 'POST',
      body: JSON.stringify({ acao: 'ACEITAR' }),
    });

    await expect(anaCard).toContainText('Avaliada · 8,8', { timeout: 10_000 });
  });

  test('student can no longer vote once the round is decided via real websocket event', async ({
    page,
  }) => {
    const { sessionId, roundId, sessionPath } = await createSessionWithPoker(
      `Poker Aluno ${suffix}`,
    );

    await applySession(page, joao);
    const wsReady = page.waitForEvent('websocket', (ws) => ws.url().includes('/socket.io/'));
    await page.goto(`${sessionPath}/planning-poker`);
    await wsReady;

    await expect(page.getByRole('button', { name: 'Votar' })).toBeVisible();

    await apiRequest(joao.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/voto`, {
      method: 'PUT',
      body: JSON.stringify({ nota: 9.0 }),
    });
    await apiRequest(carlos.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/revelar`, {
      method: 'POST',
    });
    await apiRequest(carlos.token, `/sessoes/${sessionId}/poker/rodadas/${roundId}/decisao`, {
      method: 'POST',
      body: JSON.stringify({ acao: 'ACEITAR' }),
    });

    await expect(page.getByText('Aguarde o tutor abrir a próxima rodada')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: 'Votar' })).toHaveCount(0);
  });
});
