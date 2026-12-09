import { UnprocessableEntityError } from '@/shared/errors/application.error';
import { type RoomAccessService } from '@/rooms/application/services/room-access.service';
import { Formula, FormulaScope } from '../../domain/entities/formula.entity';
import { FinalGradeFormulaUseCase } from './final-grade-formula.use-case';

import { stub } from '@/shared/testing/stub';
describe('FinalGradeFormulaUseCase', () => {
  let useCase: FinalGradeFormulaUseCase;
  let active: Formula | null;
  const sessions = [
    { id: 'session-1', title: 'Sessão 1' },
    { id: 'session-2', title: 'Sessão 2' },
  ];
  const saveNewVersion = jest.fn((_old: Formula | null, next: Formula) => {
    active = next;
    return Promise.resolve(next);
  });
  const formulas = {
    findActiveByProblemAndScope: jest.fn(() => Promise.resolve(active)),
    saveNewVersion,
    deactivate: jest.fn((formula: Formula) => {
      active = active === formula ? null : active;
      return Promise.resolve();
    }),
  };
  const problems = {
    findById: jest.fn(() => Promise.resolve({ id: 'problem-1', roomId: 'room-1' })),
    listSessions: jest.fn(() => Promise.resolve(sessions)),
  };
  const roomAccess = { assertTutorCanAccessRoom: jest.fn(() => Promise.resolve()) };

  const existingFormula = () =>
    Formula.create({
      problemId: 'problem-1',
      scope: FormulaScope.PROBLEMA,
      version: 4,
      createdBy: 'tutor-1',
      components: [
        { type: 'MEDIA_SESSOES', weight: 100 },
        { type: 'SESSAO', referenceId: 'session-1', weight: 3 },
        { type: 'SESSAO', referenceId: 'session-2', weight: 1 },
      ],
    });

  beforeEach(() => {
    active = null;
    jest.clearAllMocks();
    useCase = new FinalGradeFormulaUseCase(
      stub(problems),
      formulas,
      roomAccess as unknown as RoomAccessService,
    );
  });

  it('returns simple-average defaults when no session weights are stored', async () => {
    const result = await useCase.get('room-1', 'problem-1', 'tutor-1');

    expect(result).toEqual({
      padrao: true,
      versao: null,
      sessoes: [
        { sessaoId: 'session-1', rotulo: 'Sessão 1', peso: 1 },
        { sessaoId: 'session-2', rotulo: 'Sessão 2', peso: 1 },
      ],
    });
  });

  it('reports the default session weights when only the average component is stored', async () => {
    active = Formula.create({
      problemId: 'problem-1',
      scope: FormulaScope.PROBLEMA,
      version: 4,
      createdBy: 'tutor-1',
      components: [{ type: 'MEDIA_SESSOES', weight: 100 }],
    });

    await expect(useCase.get('room-1', 'problem-1', 'tutor-1')).resolves.toMatchObject({
      padrao: true,
      versao: null,
    });
  });

  it('saves relative weights as a new version with only the session average', async () => {
    active = existingFormula();

    const result = await useCase.customize('room-1', 'problem-1', 'tutor-1', [
      { sessaoId: 'session-1', peso: 2 },
      { sessaoId: 'session-2', peso: 5 },
    ]);

    expect(active?.version).toBe(5);
    expect(
      active?.components.map(({ type, referenceId, weight }) => ({ type, referenceId, weight })),
    ).toEqual([
      { type: 'MEDIA_SESSOES', referenceId: null, weight: 100 },
      { type: 'SESSAO', referenceId: 'session-1', weight: 2 },
      { type: 'SESSAO', referenceId: 'session-2', weight: 5 },
    ]);
    expect(result).toMatchObject({ padrao: false, versao: 5 });
  });

  it('rejects a session that does not belong to the problem', async () => {
    await expect(
      useCase.customize('room-1', 'problem-1', 'tutor-1', [
        { sessaoId: 'session-1', peso: 1 },
        { sessaoId: 'other-session', peso: 1 },
      ]),
    ).rejects.toThrow(UnprocessableEntityError);
  });

  it.each([0, 10.01])('rejects invalid relative weight %s', async (peso) => {
    await expect(
      useCase.customize('room-1', 'problem-1', 'tutor-1', [
        { sessaoId: 'session-1', peso },
        { sessaoId: 'session-2', peso: 1 },
      ]),
    ).rejects.toThrow(UnprocessableEntityError);
  });

  it('restores simple session averaging by deactivating the weighted formula', async () => {
    active = existingFormula();
    const previous = active;

    const result = await useCase.restore('room-1', 'problem-1', 'tutor-1');

    expect(active).toBeNull();
    expect(result).toMatchObject({ padrao: true, versao: null });
    expect(formulas.deactivate).toHaveBeenCalledWith(previous);
  });

  it('rejects when the problem is not found in the room', async () => {
    problems.findById.mockResolvedValue(null);

    await expect(useCase.get('room-1', 'missing-problem', 'tutor-1')).rejects.toThrow(
      'Problema não encontrado na sala informada.',
    );
  });
});
