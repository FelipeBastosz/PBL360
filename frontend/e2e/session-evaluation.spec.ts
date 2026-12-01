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

interface EvaluationResponse {
  criterios: Array<{ id: string; nome: string; peso: number }>;
}

test.describe.configure({ mode: 'serial' });

test.describe('Session Student Evaluation - Feedback Templates (Full-Stack E2E)', () => {
  const suffix = Date.now();
  let carlos: AuthSession;
  let ana: AuthSession;
  let room: CreatedRoom;
  let problem: CreatedResource;
  let session: CreatedResource;
  let templates: FeedbackTemplate[];
  let criteria: Array<{ id: string; nome: string; peso: number }>;
  let evaluationUrl: string;

  test.beforeAll(async () => {
    await skipIfBackendUnavailable();
    carlos = await signInViaApi('carlos@uefs.br');
    ana = await signInViaApi('20240001@discente.uefs.br');

    room = await apiRequest<CreatedRoom>(carlos.token, '/salas', {
      method: 'POST',
      body: JSON.stringify({
        nome: `E2E Avaliação Sala ${suffix}`,
        codigoDisciplina: 'EXA801',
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
        titulo: `E2E Avaliação Problema ${suffix}`,
        descricao: 'Problema para testes de avaliação individual.',
        dataInicio: '01-08-2026',
        dataFim: '15-08-2026',
      }),
    });

    session = await apiRequest<CreatedResource>(
      carlos.token,
      `/salas/${room.id}/problemas/${problem.id}/sessoes`,
      {
        method: 'POST',
        body: JSON.stringify({
          titulo: `E2E Avaliação Sessão ${suffix}`,
          descricao: 'Sessão para testes de avaliação individual.',
          data: '05-08-2026',
        }),
      },
    );

    await apiRequest(carlos.token, `/sessoes/${session.id}/chamada`, {
      method: 'PUT',
      body: JSON.stringify({
        registros: [{ alunoId: ana.usuario.id, status: 'PRESENTE', lugar: 1, justificativa: null }],
      }),
    });

    templates = await apiRequest<FeedbackTemplate[]>(carlos.token, '/modelos-feedback');
    expect(templates.length).toBeGreaterThan(0);

    const evalData = await apiRequest<EvaluationResponse>(
      carlos.token,
      `/sessoes/${session.id}/avaliacoes/${ana.usuario.id}`,
    );
    criteria = evalData.criterios;
    expect(criteria.length).toBeGreaterThan(0);

    evaluationUrl = `/turmas/${room.id}/problemas/${problem.id}/sessoes/${session.id}/avaliar/${ana.usuario.id}`;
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
    await apiRequest(carlos.token, `/sessoes/${session.id}/alunos/${ana.usuario.id}/feedback`, {
      method: 'PUT',
      body: JSON.stringify({ texto: '' }),
    });
    await apiRequest(carlos.token, `/sessoes/${session.id}/avaliacoes/${ana.usuario.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        itens: criteria.map((c, index) => ({
          criterioId: c.id,
          nota: index === 0 ? 6.0 : 7.0,
        })),
        enviar: false,
      }),
    });
    await applySession(page, carlos);
  });

  test('selects template on empty field without PUT side effects, allows editing, and saves draft without template IDs', async ({
    page,
  }) => {
    const template = templates[0];
    let evalPutCount = 0;
    let feedbackPutCount = 0;
    const capturedFeedbackPayloads: Array<Record<string, unknown>> = [];

    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes(`/avaliacoes/${ana.usuario.id}`)) {
        evalPutCount++;
      }
      if (req.method() === 'PUT' && req.url().includes(`/alunos/${ana.usuario.id}/feedback`)) {
        feedbackPutCount++;
        capturedFeedbackPayloads.push(req.postDataJSON() as Record<string, unknown>);
      }
    });

    await page.goto('/turmas');
    await page.goto(evaluationUrl);

    const feedbackField = page.getByPlaceholder(/Escreva aqui um feedback para o\(a\) aluno\(a\)/i);
    await expect(feedbackField).toHaveValue('');

    await page.getByRole('button', { name: /Usar modelo/i }).click();

    const templateDialog = page.getByRole('dialog', { name: 'Modelos de feedback' });
    await expect(templateDialog).toBeVisible();
    await expect(templateDialog.getByText(template.titulo)).toBeVisible();

    await templateDialog.getByRole('button', { name: new RegExp(template.titulo, 'i') }).click();
    await expect(templateDialog).not.toBeVisible();

    expect(evalPutCount).toBe(0);
    expect(feedbackPutCount).toBe(0);
    await expect(feedbackField).toHaveValue(template.texto);

    await feedbackField.focus();
    await feedbackField.press('End');
    await page.keyboard.type(' Manteve ótimo foco no problema.');

    const expectedFinalFeedback = `${template.texto} Manteve ótimo foco no problema.`;
    await expect(feedbackField).toHaveValue(expectedFinalFeedback);

    const evalSavePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/avaliacoes/${ana.usuario.id}`) &&
        res.request().method() === 'PUT' &&
        res.ok(),
    );
    const feedbackSavePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/alunos/${ana.usuario.id}/feedback`) &&
        res.request().method() === 'PUT' &&
        res.ok(),
    );

    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await Promise.all([evalSavePromise, feedbackSavePromise]);

    expect(evalPutCount).toBe(1);
    expect(feedbackPutCount).toBe(1);
    expect(capturedFeedbackPayloads[0]).toEqual({ texto: expectedFinalFeedback });
    expect(JSON.stringify(capturedFeedbackPayloads[0])).not.toContain(template.id);

    await expect(page).not.toHaveURL(new RegExp(evaluationUrl));
    await page.goto(evaluationUrl);
    await expect(feedbackField).toHaveValue(expectedFinalFeedback);
  });

  test('preserves existing text on cancel/close and concatenates selected template with spacing', async ({
    page,
  }) => {
    const template = templates[0];
    let feedbackPutCount = 0;
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes(`/alunos/${ana.usuario.id}/feedback`)) {
        feedbackPutCount++;
      }
    });

    await page.goto('/turmas');
    await page.goto(evaluationUrl);

    const feedbackField = page.getByPlaceholder(/Escreva aqui um feedback para o\(a\) aluno\(a\)/i);
    await feedbackField.fill('Observação inicial do tutor.');

    const useTemplateBtn = page.getByRole('button', { name: /Usar modelo/i });
    const templateDialog = page.getByRole('dialog', { name: 'Modelos de feedback' });

    await useTemplateBtn.click();
    await expect(templateDialog).toBeVisible();
    await templateDialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(templateDialog).not.toBeVisible();
    await expect(feedbackField).toHaveValue('Observação inicial do tutor.');

    await useTemplateBtn.click();
    await expect(templateDialog).toBeVisible();
    await templateDialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(templateDialog).not.toBeVisible();
    await expect(feedbackField).toHaveValue('Observação inicial do tutor.');

    await useTemplateBtn.click();
    await templateDialog.getByRole('button', { name: new RegExp(template.titulo, 'i') }).click();

    await expect(feedbackField).toHaveValue(`Observação inicial do tutor.\n\n${template.texto}`);
    expect(feedbackPutCount).toBe(0);
  });

  test('explains and prevents exceeding 2000 characters in template selector and blocks submission when over limit', async ({
    page,
  }) => {
    const longestTemplate = [...templates].sort((a, b) => b.texto.length - a.texto.length)[0];
    await page.goto('/turmas');
    await page.goto(evaluationUrl);

    const feedbackField = page.getByPlaceholder(/Escreva aqui um feedback para o\(a\) aluno\(a\)/i);
    await feedbackField.fill('a'.repeat(1980));

    await page.getByRole('button', { name: /Usar modelo/i }).click();
    const templateDialog = page.getByRole('dialog', { name: 'Modelos de feedback' });
    await expect(templateDialog).toBeVisible();

    const longTemplateBtn = templateDialog.getByRole('button', {
      name: new RegExp(longestTemplate.titulo, 'i'),
    });
    await expect(longTemplateBtn).toBeDisabled();
    await expect(templateDialog.getByText('Excede limite (2000 carac.)').first()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(templateDialog).not.toBeVisible();

    await feedbackField.fill('a'.repeat(2005));

    const limitAlert = page.getByRole('alert');
    await expect(limitAlert).toContainText(
      'O feedback ultrapassa o limite de 2000 caracteres (2005/2000)',
    );
    await expect(page.getByRole('button', { name: 'Enviar avaliação e feedback' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled();
  });

  test('recovers from catalog API 500 error and submits manual feedback via real API', async ({
    page,
  }) => {
    let failFirstCatalog = true;
    await page.route('**/api/modelos-feedback', async (route) => {
      if (failFirstCatalog) {
        failFirstCatalog = false;
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Erro interno' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/turmas');
    await page.goto(evaluationUrl);

    await page.getByRole('button', { name: /Usar modelo/i }).click();
    const templateDialog = page.getByRole('dialog', { name: 'Modelos de feedback' });
    await expect(
      templateDialog.getByText('Não foi possível carregar os modelos de feedback.'),
    ).toBeVisible();

    await templateDialog.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(templateDialog.getByText(templates[0].titulo)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(templateDialog).not.toBeVisible();

    const feedbackField = page.getByPlaceholder(/Escreva aqui um feedback para o\(a\) aluno\(a\)/i);
    const manualText = 'Feedback digitado manualmente após falha inicial do catálogo.';
    await feedbackField.fill(manualText);

    const feedbackSavePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/alunos/${ana.usuario.id}/feedback`) &&
        res.request().method() === 'PUT' &&
        res.ok(),
    );
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await feedbackSavePromise;

    await expect(page).not.toHaveURL(new RegExp(evaluationUrl));
    await page.goto(evaluationUrl);
    await expect(feedbackField).toHaveValue(manualText);
  });

  test('supports mobile viewport without horizontal overflow and full keyboard navigation', async ({
    page,
  }) => {
    const template = templates[0];
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(evaluationUrl);

    const hasPageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasPageOverflow).toBe(false);

    const useTemplateBtn = page.getByRole('button', { name: /Usar modelo/i });
    await useTemplateBtn.focus();
    await page.keyboard.press('Enter');

    const templateDialog = page.getByRole('dialog', { name: 'Modelos de feedback' });
    await expect(templateDialog).toBeVisible();
    await expect(templateDialog.getByText(template.titulo)).toBeVisible();

    const hasModalOverflow = await templateDialog.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(hasModalOverflow).toBe(false);

    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const focusInsideDialog = await templateDialog.evaluate((el) =>
        el.contains(document.activeElement),
      );
      expect(focusInsideDialog).toBe(true);
    }

    await page.keyboard.press('Escape');
    await expect(templateDialog).not.toBeVisible();
    await expect(useTemplateBtn).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(templateDialog).toBeVisible();

    const firstTemplateBtn = templateDialog.getByRole('button', {
      name: new RegExp(template.titulo, 'i'),
    });
    await firstTemplateBtn.focus();
    await page.keyboard.press('Enter');

    await expect(templateDialog).not.toBeVisible();
    const feedbackField = page.getByPlaceholder(/Escreva aqui um feedback para o\(a\) aluno\(a\)/i);
    await expect(feedbackField).toHaveValue(template.texto);
  });

  test('clears previously saved individual session feedback to 0 chars, preserves grades, and stays empty after reload', async ({
    page,
  }) => {
    await apiRequest(carlos.token, `/sessoes/${session.id}/alunos/${ana.usuario.id}/feedback`, {
      method: 'PUT',
      body: JSON.stringify({ texto: 'Feedback individual anterior da sessão.' }),
    });

    await page.goto('/turmas');
    await page.goto(evaluationUrl);

    const feedbackField = page.getByPlaceholder(/Escreva aqui um feedback para o\(a\) aluno\(a\)/i);
    await expect(feedbackField).toHaveValue('Feedback individual anterior da sessão.');

    await feedbackField.fill('');
    await expect(page.getByText('0/2000')).toBeVisible();

    const evalSavePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/avaliacoes/${ana.usuario.id}`) &&
        res.request().method() === 'PUT' &&
        res.ok(),
    );
    const feedbackSavePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/alunos/${ana.usuario.id}/feedback`) &&
        res.request().method() === 'PUT' &&
        res.ok(),
    );

    await page.getByRole('button', { name: 'Salvar rascunho' }).click();
    await Promise.all([evalSavePromise, feedbackSavePromise]);

    await expect(page).not.toHaveURL(new RegExp(evaluationUrl));
    await page.goto(evaluationUrl);
    await expect(feedbackField).toHaveValue('');
    await expect(page.getByRole('textbox', { name: `Nota de ${criteria[0].nome}` })).toHaveValue(
      '6,0',
    );
    if (criteria[1]) {
      await expect(page.getByRole('textbox', { name: `Nota de ${criteria[1].nome}` })).toHaveValue(
        '7,0',
      );
    }
  });
});
