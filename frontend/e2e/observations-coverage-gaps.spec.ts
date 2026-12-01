import { expect, test, type Page } from '@playwright/test';
import {
  apiRequest,
  signInViaApi,
  skipIfBackendUnavailable,
  type AuthSession,
} from './helpers/api';

async function switchSession(page: Page, session: AuthSession) {
  await page.goto('/entrar');
  await page.evaluate((storedSession) => {
    localStorage.setItem('pbl360.session', JSON.stringify(storedSession));
  }, session);
}

async function createObservationScenario() {
  const tutor = await signInViaApi('carlos@uefs.br');
  const coTutor = await signInViaApi('maria@uefs.br');
  const ana = await signInViaApi('20240001@discente.uefs.br');
  const joao = await signInViaApi('20240002@discente.uefs.br');

  const room = await apiRequest<{ id: string; codigoSala: string }>(tutor.token, '/salas', {
    method: 'POST',
    body: JSON.stringify({
      nome: `E2E Obs Gaps ${Date.now()}`,
      codigoDisciplina: 'EXA801',
      semestre: '2026.2',
    }),
  });
  await apiRequest(tutor.token, `/salas/${room.id}/professores`, {
    method: 'POST',
    body: JSON.stringify({ professorId: coTutor.usuario.id }),
  });
  for (const student of [ana, joao]) {
    await apiRequest(student.token, '/salas/ingressar/codigo', {
      method: 'POST',
      body: JSON.stringify({ codigoSala: room.codigoSala }),
    });
  }

  const problem = await apiRequest<{ id: string }>(tutor.token, `/salas/${room.id}/problemas`, {
    method: 'POST',
    body: JSON.stringify({ titulo: 'Problema Observações E2E' }),
  });
  const session = await apiRequest<{ id: string }>(
    tutor.token,
    `/salas/${room.id}/problemas/${problem.id}/sessoes`,
    {
      method: 'POST',
      body: JSON.stringify({
        titulo: 'Sessão Observações E2E',
        descricao: null,
        data: '10-12-2026',
      }),
    },
  );

  await apiRequest(tutor.token, `/sessoes/${session.id}/chamada`, {
    method: 'PUT',
    body: JSON.stringify({
      registros: [
        { alunoId: ana.usuario.id, status: 'PRESENTE', lugar: 1 },
        { alunoId: joao.usuario.id, status: 'PRESENTE', lugar: 2 },
      ],
    }),
  });

  const tags = await apiRequest<Array<{ id: string; nome: string }>>(tutor.token, '/marcacoes');
  const atraso = tags.find((tag) => tag.nome === 'Atraso');
  expect(atraso).toBeDefined();

  for (let i = 0; i < 2; i += 1) {
    await apiRequest(tutor.token, `/sessoes/${session.id}/alunos/${ana.usuario.id}/observacoes`, {
      method: 'POST',
      body: JSON.stringify({ marcacaoIds: [atraso!.id] }),
    });
  }

  await apiRequest(tutor.token, `/sessoes/${session.id}/poker`, {
    method: 'POST',
    body: JSON.stringify({ anonimo: false, ordem: 'MANUAL' }),
  });
  const roundAna = await apiRequest<{ rodadaId: string }>(
    tutor.token,
    `/sessoes/${session.id}/poker/rodadas`,
    {
      method: 'POST',
      body: JSON.stringify({ alunoId: ana.usuario.id }),
    },
  );
  await apiRequest(joao.token, `/sessoes/${session.id}/poker/rodadas/${roundAna.rodadaId}/voto`, {
    method: 'PUT',
    body: JSON.stringify({ nota: 8 }),
  });
  await apiRequest(
    tutor.token,
    `/sessoes/${session.id}/poker/rodadas/${roundAna.rodadaId}/revelar`,
    { method: 'POST' },
  );
  await apiRequest(
    tutor.token,
    `/sessoes/${session.id}/poker/rodadas/${roundAna.rodadaId}/decisao`,
    {
      method: 'POST',
      body: JSON.stringify({ acao: 'ACEITAR' }),
    },
  );

  // Open a live round for João so Ana sees the student Planning Poker voting screen.
  await apiRequest(tutor.token, `/sessoes/${session.id}/poker/rodadas`, {
    method: 'POST',
    body: JSON.stringify({ alunoId: joao.usuario.id }),
  });

  return {
    tutor,
    coTutor,
    ana,
    roomId: room.id,
    problemId: problem.id,
    sessionId: session.id,
  };
}

test.describe('E2E Full-Stack: lacunas de cobertura de observações (#612)', () => {
  test.beforeEach(async () => {
    await skipIfBackendUnavailable();
  });

  test('valida histórico somente leitura sob demanda, 403 real de co-tutor e isolamento do aluno no Planning Poker', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const scenario = await createObservationScenario();
    const baseSessionUrl = `/turmas/${scenario.roomId}/problemas/${scenario.problemId}/sessoes/${scenario.sessionId}`;

    try {
      // 1. Histórico de avaliações: carregamento sob demanda e modo somente leitura
      await switchSession(page, scenario.tutor);

      let obsCalls = 0;
      let catalogCalls = 0;
      const trackHistoryRequests = (req: { url: () => string }) => {
        const pathname = new URL(req.url()).pathname;
        if (pathname.includes('/observacoes')) obsCalls += 1;
        if (pathname === '/api/marcacoes') catalogCalls += 1;
      };
      page.on('request', trackHistoryRequests);

      await page.goto(`${baseSessionUrl}/historico`);
      await expect(page.getByRole('button', { name: 'Ajustar nota de Ana Souza' })).toBeVisible({
        timeout: 10_000,
      });
      expect(obsCalls).toBe(0);

      await page.getByRole('button', { name: 'Ajustar nota de Ana Souza' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      const accordionToggle = dialog.getByRole('button', { name: /Observações da sessão/i });
      await expect(accordionToggle).toBeVisible({ timeout: 10_000 });
      await accordionToggle.click();

      const obsRegion = dialog.getByRole('region', { name: 'Observações da sessão' });
      await expect(obsRegion.getByLabel('2 marcações')).toHaveText('2');
      await expect(obsRegion.getByRole('listitem').getByText('Atraso')).toBeVisible();
      await expect(
        obsRegion.getByRole('button', { name: /Aumentar|Diminuir|Marcar|Outras marcações/i }),
      ).toHaveCount(0);
      expect(obsCalls).toBeGreaterThan(0);
      expect(catalogCalls).toBe(0);
      page.off('request', trackHistoryRequests);

      // 2. Co-tutor recebe 403 real ao tentar desfazer marcação criada pelo titular e faz rollback
      await switchSession(page, scenario.coTutor);
      await page.goto(`${baseSessionUrl}/avaliar/${scenario.ana.usuario.id}/marcacoes`);

      await expect(page.getByText('2 marcações')).toBeVisible({ timeout: 10_000 });
      await page.getByRole('button', { name: 'Diminuir Atraso' }).click();

      await expect(page.getByRole('alert')).toContainText(
        'Só quem registrou a observação pode desfazê-la.',
        { timeout: 10_000 },
      );
      await expect(page.getByText('2 marcações')).toBeVisible();

      // 3. Visão do aluno no Planning Poker não exibe nem consulta observações/marcações
      await switchSession(page, scenario.ana);

      let studentObsRequests = 0;
      const trackStudentRequests = (req: { url: () => string }) => {
        const pathname = new URL(req.url()).pathname;
        if (pathname.includes('/observacoes') || pathname.includes('/marcacoes')) {
          studentObsRequests += 1;
        }
      };
      page.on('request', trackStudentRequests);

      await page.goto(`${baseSessionUrl}/planning-poker`);
      await expect(page.getByText('João Silva')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('button', { name: /Observações da sessão/i })).toHaveCount(0);
      await expect(page.getByText(/Marcações/i)).toHaveCount(0);
      expect(studentObsRequests).toBe(0);
      page.off('request', trackStudentRequests);
    } finally {
      await apiRequest(scenario.tutor.token, `/salas/${scenario.roomId}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
  });
});
