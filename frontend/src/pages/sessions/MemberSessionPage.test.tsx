import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import { evaluationService } from '@/services/evaluation.service';
import { planningPokerService } from '@/services/planningPoker.service';
import { problemService } from '@/services/problem.service';
import { sessionService } from '@/services/session.service';
import { sessionStore } from '@/services/sessionStore';
import { userService } from '@/services/user.service';
import { renderApp, sessionFor, studentUser } from '@/testing/renderApp';
import type { MemberSession } from '@/types/session';

vi.mock('@/services/problem.service', () => ({
  problemService: { getById: vi.fn() },
}));

vi.mock('@/services/session.service', () => ({
  sessionService: {
    getById: vi.fn(),
    getForMember: vi.fn(),
    listAttachments: vi.fn().mockResolvedValue([]),
    getReleases: vi.fn(),
  },
}));

vi.mock('@/services/user.service');

vi.mock('@/services/planningPoker.service', () => ({
  planningPokerService: {
    getState: vi.fn(),
    getAvailability: vi.fn(),
    start: vi.fn(),
  },
}));

vi.mock('@/services/evaluation.service', () => ({
  evaluationService: {
    getMyEvaluationsSummary: vi.fn(),
    listSessionPeers: vi.fn(),
    getSelfAssessment: vi.fn(),
  },
}));

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ notify: vi.fn() }),
}));

const session: MemberSession = {
  id: 's1',
  titulo: 'Sessão',
  descricao: null,
  data: '12-08-2026',
  ordem: 1,
  status: 'agendada',
  problemaId: 'p1',
  salaId: 'r1',
  problemaTitulo: 'Problema 1',
};

const memberFound = () => vi.mocked(sessionService.getForMember).mockResolvedValue(session);

const memberForbidden = () =>
  vi
    .mocked(sessionService.getForMember)
    .mockRejectedValue(new ApiError(403, ['Você não participa desta sala.']));

function openAs(user = studentUser, arrangeMemberSession = memberFound) {
  vi.mocked(userService.getPhoto).mockRejectedValue(new ApiError(404, ['sem foto']));
  arrangeMemberSession();
  vi.mocked(sessionService.listAttachments).mockResolvedValue([]);
  vi.mocked(sessionService.getById).mockResolvedValue(session);
  vi.mocked(sessionService.getReleases).mockResolvedValue({
    autoavaliacao: { liberada: false, prazo: null, enviadas: 0, esperadas: 10 },
    pares: { liberada: false, prazo: null, enviadas: 0, esperadas: 10 },
    atualizadoEm: '2026-08-12',
    atualizadoPor: 'tutor-1',
  });
  vi.mocked(problemService.getById).mockResolvedValue({
    id: 'p1',
    salaId: 'r1',
    titulo: 'Problema 1',
    descricao: null,
    ordem: 1,
    dataInicio: null,
    dataFim: null,
    tabelaId: null,
    autoavaliacaoLiberada: false,
    avaliacaoEntreParesLiberada: false,
    liberadoEm: null,
    prazoAutoavaliacao: null,
    criadoPor: 'tutor-1',
    criadoEm: '2026-08-12',
    atualizadoEm: '2026-08-12',
  });
  vi.mocked(planningPokerService.getState).mockRejectedValue(new ApiError(404, ['sem poker']));
  vi.mocked(evaluationService.getMyEvaluationsSummary).mockRejectedValue(
    new ApiError(404, ['sem avaliações']),
  );
  vi.mocked(evaluationService.listSessionPeers).mockRejectedValue(new ApiError(404, ['sem pares']));
  vi.mocked(evaluationService.getSelfAssessment).mockResolvedValue({ papel: null } as never);
  sessionStore.save(sessionFor(user));
  return renderApp('/sessoes/s1');
}

describe('MemberSessionPage', () => {
  beforeAll(async () => {
    await import('./MemberSessionPage');
    await import('./SessionHubPage');
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
    localStorage.clear();
  });

  it('opens the student session screen nested under its problem', async () => {
    openAs();

    expect(
      await screen.findByRole('heading', { name: 'Anexos da Sessão' }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar para as sessões/i })).toHaveAttribute(
      'href',
      '/turmas/r1/problemas/p1',
    );
  });

  it('explains when the student cannot open the session', async () => {
    openAs(studentUser, memberForbidden);

    expect(await screen.findByText('Você não participa desta sala.')).toBeInTheDocument();
  });
});
