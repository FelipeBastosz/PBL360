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

test.describe.configure({ mode: 'serial' });

test.describe('Session General Evaluations Flow (Full-Stack E2E)', () => {
  const suffix = Date.now();
  let carlos: AuthSession;
  let maria: AuthSession;
  let ana: AuthSession;
  let room: CreatedRoom;
  let problem: CreatedResource;
  let session1: CreatedResource;
  let session2: CreatedResource;
  let session1Url: string;
  let session2Url: string;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
    maria = await signInViaApi('maria@uefs.br');
    ana = await signInViaApi('20240001@discente.uefs.br');

    room = await apiRequest<CreatedRoom>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Feedback Geral ${suffix}`,
        codigoDisciplina: 'EXA801',
        semestre: '2026.2',
      }),
    });

    await apiRequest(carlos.token, `/salas/${room.id}/professores`, {
      method: 'POST',
      body: JSON.stringify({ professorId: maria.usuario.id }),
    });

    await apiRequest(ana.token, '/salas/ingressar/codigo', {
      method: 'POST',
      body: JSON.stringify({ codigoSala: room.codigoSala }),
    });

    problem = await apiRequest<CreatedResource>(carlos.token, `/salas/${room.id}/problemas`, {
      method: 'POST',
      body: JSON.stringify({
        titulo: `E2E Feedback Geral Problema ${suffix}`,
        descricao: 'Problema para testes de feedback geral da sessão.',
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
          titulo: `Sessão 1 Geral ${suffix}`,
          descricao: 'Sessão com feedbacks.',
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
          titulo: `Sessão 2 Sem Avaliações ${suffix}`,
          descricao: 'Sessão sem avaliações.',
          data: '08-08-2026',
        }),
      },
    );

    session1Url = `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session1.id}`;
    session2Url = `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session2.id}`;
  });

  test.afterAll(async () => {
    if (!carlos || !room) return;
    try {
      await apiRequest(carlos.token, `/salas/${room.id}`, { method: 'DELETE' });
    } catch {
      // ignore cleanup failures
    }
  });

  test('teacher registers, edits, and clears general evaluation on session hub with persistence', async ({
    page,
  }) => {
    await applySession(page, carlos);
    await page.goto(session1Url);

    const generalCard = page
      .getByRole('heading', { level: 3, name: 'Feedback Geral da Sessão' })
      .locator('..')
      .locator('..')
      .locator('..');
    await expect(generalCard).toBeVisible();
    await expect(
      generalCard.getByRole('heading', { name: 'Feedback Geral da Sessão' }),
    ).toBeVisible();
    await expect(
      page.getByText('Nenhum feedback geral registrado para a turma ainda.'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Registrar feedback' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
      page.getByText('Consolidado de feedback para todos os alunos na sessão'),
    ).toBeVisible();

    await page
      .getByLabel(/Comentário Geral/i)
      .fill('A turma demonstrou excelente argumentação na sessão de hoje.');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(
      page.getByText('A turma demonstrou excelente argumentação na sessão de hoje.'),
    ).toBeVisible();
    await expect(generalCard.getByText('Carlos Mendes')).toBeVisible();

    await page.getByRole('button', { name: 'Editar feedback geral' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page
      .getByLabel(/Comentário Geral/i)
      .fill('A turma demonstrou excelente argumentação e planejamento na sessão.');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(
      page.getByText('A turma demonstrou excelente argumentação e planejamento na sessão.'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Editar feedback geral' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel(/Comentário Geral/i).fill('');
    await expect(page.getByText('0 / 2000')).toBeVisible();
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(
      page.getByText('Nenhum feedback geral registrado para a turma ainda.'),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByText('Nenhum feedback geral registrado para a turma ainda.'),
    ).toBeVisible();
  });

  test('co-tutor views existing evaluation and registers own feedback without editing other tutor feedback', async ({
    page,
  }) => {
    await apiRequest(carlos.token, `/sessoes/${session1.id}/avaliacao-geral`, {
      method: 'PUT',
      body: JSON.stringify({
        texto: 'A turma demonstrou excelente argumentação e planejamento na sessão.',
      }),
    });

    await applySession(page, maria);
    await page.goto(session1Url);

    const generalCard = page
      .getByRole('heading', { level: 3, name: 'Feedback Geral da Sessão' })
      .locator('..')
      .locator('..')
      .locator('..');
    await expect(generalCard).toBeVisible();
    await expect(generalCard.getByText('Carlos Mendes')).toBeVisible();
    await expect(
      generalCard.getByText('A turma demonstrou excelente argumentação e planejamento na sessão.'),
    ).toBeVisible();
    await expect(generalCard.getByRole('button', { name: 'Editar feedback geral' })).toHaveCount(0);

    const addBtn = generalCard.getByRole('button', { name: 'Registrar meu feedback' });
    await expect(addBtn).toBeVisible();
    await addBtn.click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await page
      .getByLabel(/Comentário Geral/i)
      .fill('Observações da co-tutoria: excelente engajamento.');
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(
      generalCard.getByText('Observações da co-tutoria: excelente engajamento.'),
    ).toBeVisible();
    await expect(generalCard.getByText('Maria Santos')).toBeVisible();
    await expect(generalCard.getByRole('button', { name: 'Editar feedback geral' })).toHaveCount(1);
    await expect(generalCard.getByRole('button', { name: 'Registrar meu feedback' })).toHaveCount(
      0,
    );
  });

  test('student accesses general and individual evaluation via feedback page under DA TURMA and INDIVIDUAL', async ({
    page,
  }) => {
    await apiRequest(carlos.token, `/sessoes/${session1.id}/avaliacao-geral`, {
      method: 'PUT',
      body: JSON.stringify({
        texto: 'A turma demonstrou excelente argumentação e planejamento na sessão.',
      }),
    });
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
    await apiRequest(carlos.token, `/sessoes/${session1.id}/avaliacoes/${ana.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: evalData.criterios.map((c) => ({ criterioId: c.id, nota: 9.0 })),
        enviar: true,
      }),
    });
    await apiRequest(carlos.token, `/sessoes/${session1.id}/alunos/${ana.usuario.id}/feedback`, {
      method: 'PUT',
      body: JSON.stringify({ texto: 'Excelente participação individual no grupo.' }),
    });

    await applySession(page, ana);
    await page.goto(session1Url);

    await expect(page.getByRole('heading', { name: 'Feedback Geral da Sessão' })).toHaveCount(0);

    const feedbackLink = page.getByRole('link', { name: /Notas e Feedbacks/i });
    await expect(feedbackLink).toBeVisible();
    await feedbackLink.click();

    await expect(page).toHaveURL(/\/feedback$/);

    const turmaSection = page.getByRole('region', { name: 'Feedback da Turma' });
    await expect(turmaSection.getByRole('heading', { name: 'DA TURMA' })).toBeVisible();
    await expect(
      turmaSection.getByText('A turma demonstrou excelente argumentação e planejamento na sessão.'),
    ).toBeVisible();
    await expect(turmaSection.getByText('Carlos Mendes')).toBeVisible();

    const individualSection = page.getByRole('region', { name: 'Feedback Individual' });
    await expect(individualSection.getByRole('heading', { name: 'INDIVIDUAL' })).toBeVisible();
    await expect(
      individualSection.getByText('Excelente participação individual no grupo.'),
    ).toBeVisible();
    await expect(individualSection.getByText('Carlos Mendes')).toBeVisible();
    await expect(individualSection.getByTestId('feedback-nota')).toHaveText('Nota 9,0');

    await expect(page.getByRole('button', { name: /Editar/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Registrar/i })).toHaveCount(0);
  });

  test('student does not have access to feedback when evaluations are unavailable', async ({
    page,
  }) => {
    await applySession(page, ana);
    await page.goto(session2Url);

    await expect(page.getByRole('heading', { name: 'Feedback Geral da Sessão' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Notas e Feedbacks/i })).toHaveCount(0);
    await expect(page.getByText('Notas e Feedbacks')).toBeVisible();
    await expect(page.getByText('Indisponível')).toBeVisible();
  });
});
