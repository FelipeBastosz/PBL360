import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedShell } from './helpers/terms';

const TUTOR_SESSION = {
  token: 'mock-tutor-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-1',
    nome: 'Carlos Silva',
    email: 'carlos@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const COTUTOR_SESSION = {
  token: 'mock-cotutor-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'tutor-2',
    nome: 'Maria Santos',
    email: 'maria@uefs.br',
    tipo: 'PROFESSOR',
    ativo: true,
  },
};

const STUDENT_SESSION = {
  token: 'mock-student-token',
  expiraEm: new Date(Date.now() + 3600 * 1000).toISOString(),
  usuario: {
    id: 'st-1',
    nome: 'Ana Souza',
    email: '20240001@discente.uefs.br',
    tipo: 'ALUNO',
    matricula: '20240001',
    ativo: true,
  },
};

async function setupUser(
  page: Page,
  session: typeof TUTOR_SESSION | typeof COTUTOR_SESSION | typeof STUDENT_SESSION,
) {
  await page.addInitScript((s) => {
    localStorage.setItem('pbl360.session', JSON.stringify(s));
  }, session);
  await mockAuthenticatedShell(page);
  await page.route('**/api/usuarios/*/foto', (route) => route.fulfill({ status: 404 }));
}

test.describe('Student Observations E2E Coverage Gaps (#612)', () => {
  test('shows student observations read-only and on-demand inside evaluation history adjustment modal', async ({
    page,
  }) => {
    await setupUser(page, TUTOR_SESSION);
    let obsCalls = 0;
    let catalogCalls = 0;

    await page.route('**/api/marcacoes', (route) => {
      catalogCalls += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });

    await page.route('**/api/sessoes/sess-1/historico-avaliacoes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          alunos: [
            {
              alunoId: 'st-1',
              nome: 'Ana Souza',
              matricula: '20240001',
              notaAluno: 8.5,
              notaAlunoOriginal: 8.5,
              notaTutor: 8.0,
              notaPares: null,
              avaliacoesPares: 0,
              situacaoAjuste: 'SEM_AJUSTE',
              origem: 'AUTOAVALIACAO',
            },
          ],
        }),
      }),
    );

    await page.route('**/api/sessoes/sess-1/historico-avaliacoes/st-1', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          aluno: { alunoId: 'st-1', nome: 'Ana Souza' },
          autoavaliacao: {
            status: 'ENVIADA',
            enviadaEm: '2026-11-29T12:00:00.000Z',
            notaConsolidada: 8.5,
            itens: [],
          },
          pares: [],
          planningPoker: null,
          ajustes: [],
        }),
      }),
    );

    await page.route('**/api/sessoes/sess-1/alunos/st-1/observacoes', (route) => {
      obsCalls += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          observacoes: [
            {
              id: 'obs-1',
              marcacoes: [{ id: 't1', nome: 'Boa síntese' }],
              texto: null,
              criadaEm: '2026-11-29T10:00:00.000Z',
            },
          ],
          contagem: { t1: 2 },
        }),
      });
    });

    await page.goto('/turmas/room-1/problemas/prob-1/sessoes/sess-1/historico');

    await expect(page.getByText('Ana Souza')).toBeVisible();
    expect(obsCalls).toBe(0);

    await page.getByRole('button', { name: 'Ajustar nota de Ana Souza' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const accordionToggle = dialog.getByRole('button', { name: /Observações da sessão/i });
    await expect(accordionToggle).toBeVisible();
    await accordionToggle.click();

    const obsRegion = dialog.getByRole('region', { name: 'Observações da sessão' });
    await expect(obsRegion.getByLabel('2 marcações')).toHaveText('2');
    await expect(obsRegion.getByRole('listitem').getByText('Boa síntese')).toBeVisible();
    await expect(obsRegion.getByRole('listitem').getByText('2', { exact: true })).toBeVisible();
    await expect(
      obsRegion.getByRole('button', { name: /Aumentar|Diminuir|Marcar|Outras marcações/i }),
    ).toHaveCount(0);
    expect(obsCalls).toBeGreaterThan(0);
    expect(catalogCalls).toBe(0);
  });

  test('rolls back count and shows error when co-tutor gets 403 trying to undo another tutor observation', async ({
    page,
  }) => {
    await setupUser(page, COTUTOR_SESSION);

    await page.route('**/api/marcacoes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 't1', nome: 'Atraso' }]),
      }),
    );

    await page.route('**/api/sessoes/sess-1/alunos/st-1/observacoes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          observacoes: [
            {
              id: 'obs-owner-1',
              marcacoes: [{ id: 't1', nome: 'Atraso' }],
              texto: null,
              criadaEm: '2026-11-29T10:00:00.000Z',
            },
          ],
          contagem: { t1: 1 },
        }),
      }),
    );

    await page.route('**/api/observacoes/obs-owner-1', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 403,
          message: 'Só quem registrou a observação pode desfazê-la.',
        }),
      }),
    );

    await page.goto('/turmas/room-1/problemas/prob-1/sessoes/sess-1/avaliar/st-1/marcacoes');

    await expect(page.getByText(/^1 marcaç/)).toBeVisible();
    await page.getByRole('button', { name: 'Diminuir Atraso' }).click();

    await expect(page.getByRole('alert')).toContainText(
      'Só quem registrou a observação pode desfazê-la.',
    );
    await expect(page.getByText(/^1 marcaç/)).toBeVisible();
  });

  test('hides observations and makes zero observation API requests in student Planning Poker view', async ({
    page,
  }) => {
    await setupUser(page, STUDENT_SESSION);
    let observationRequests = 0;

    await page.route('**/api/**/observacoes**', (route) => {
      observationRequests += 1;
      return route.fulfill({ status: 403, body: '{}' });
    });
    await page.route('**/api/marcacoes**', (route) => {
      observationRequests += 1;
      return route.fulfill({ status: 403, body: '{}' });
    });
    await page.route('**/api/salas/minhas', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { salaId: 'room-1', nome: 'Engenharia de Software - TP01', codigoDisciplina: 'EXA801' },
        ]),
      }),
    );
    await page.route('**/api/salas/room-1/problemas', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'prob-1', titulo: 'Problema 1' }]),
      }),
    );
    await page.route('**/api/salas/room-1/sessoes', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'sess-1',
            problemaId: 'prob-1',
            titulo: 'Sessão 1',
            data: '29-11-2026',
            ordem: 1,
            status: 'ABERTA',
          },
        ]),
      }),
    );
    await page.route('**/api/sessoes/sess-1', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'sess-1',
          titulo: 'Sessão 1',
          descricao: null,
          data: '29-11-2026',
          ordem: 1,
          status: 'ABERTA',
        }),
      }),
    );
    await page.route('**/api/sessoes/sess-1/poker', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          pokerId: 'poker-1',
          anonimo: false,
          ordem: 'SEQUENCIAL',
          status: 'EM_ANDAMENTO',
          participante: true,
          participantes: [
            { alunoId: 'st-1', nome: 'Ana Souza', iniciais: 'AS', fotoUrl: null, lugar: 1 },
            { alunoId: 'st-2', nome: 'Bruno Lima', iniciais: 'BL', fotoUrl: null, lugar: 2 },
          ],
          ausentes: [],
          fila: ['st-1'],
          concluidas: [],
          rodadaAtual: {
            rodadaId: 'round-1',
            numero: 1,
            status: 'VOTANDO',
            avaliado: {
              alunoId: 'st-2',
              nome: 'Bruno Lima',
              iniciais: 'BL',
              fotoUrl: null,
              lugar: 2,
            },
            mesa: [
              {
                lugar: 1,
                alunoId: 'st-1',
                nome: 'Ana Souza',
                iniciais: 'AS',
                avaliado: false,
                votou: false,
              },
              {
                lugar: 2,
                alunoId: 'st-2',
                nome: 'Bruno Lima',
                iniciais: 'BL',
                avaliado: true,
                votou: false,
              },
            ],
            votantesEsperados: 1,
            votaram: 0,
            lugaresQueVotaram: [],
            revelacao: null,
            souAvaliado: false,
            meuVoto: null,
            meuLugar: 1,
          },
        }),
      }),
    );

    await page.goto('/turmas/room-1/problemas/prob-1/sessoes/sess-1/planning-poker');

    await expect(page.getByText('Bruno Lima')).toBeVisible();
    await expect(page.getByRole('button', { name: /Observações da sessão/i })).toHaveCount(0);
    await expect(page.getByText(/Marcações/i)).toHaveCount(0);
    expect(observationRequests).toBe(0);
  });
});
