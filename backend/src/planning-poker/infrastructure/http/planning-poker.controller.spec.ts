import { UserType } from '@/users/domain/enums/user-type.enum';
import { PokerOrder } from '../../domain/entities/planning-poker';
import { PokerOrderPayload } from '../../application/dtos/planning-poker-request.dto';
import type { ClosePlanningPokerUseCase } from '../../application/use-cases/close-planning-poker.use-case';
import type { GetPlanningPokerAvailabilityUseCase } from '../../application/use-cases/get-planning-poker-availability.use-case';
import type { GetPlanningPokerStateUseCase } from '../../application/use-cases/get-planning-poker-state.use-case';
import type { ReorderPokerQueueUseCase } from '../../application/use-cases/reorder-poker-queue.use-case';
import type { StartPlanningPokerUseCase } from '../../application/use-cases/start-planning-poker.use-case';
import { aPoker } from '../../testing/poker-fixtures';
import { stubOf } from '../../testing/poker-doubles';
import { aPokerStudent, aStudentState, aTutorState } from '../../testing/poker-view-fixtures';
import { PlanningPokerController } from './planning-poker.controller';

describe('PlanningPokerController', () => {
  const poker = aPoker({ id: 'p1', anonymous: false, order: PokerOrder.SEQUENTIAL, queue: [] });
  const tutorState = aTutorState({ poker });

  const setup = () => {
    const start = stubOf<StartPlanningPokerUseCase>({
      execute: jest.fn().mockResolvedValue(tutorState),
    });
    const getState = stubOf<GetPlanningPokerStateUseCase>({ execute: jest.fn() });
    const getAvailability = stubOf<GetPlanningPokerAvailabilityUseCase>({
      execute: jest
        .fn()
        .mockResolvedValue({ blockReason: null, presentStudents: 3, openPokerId: 'p1' }),
    });
    const reorder = stubOf<ReorderPokerQueueUseCase>({
      execute: jest.fn().mockResolvedValue(['a1', 'a2']),
    });
    const close = stubOf<ClosePlanningPokerUseCase>({
      execute: jest.fn().mockResolvedValue({
        evaluated: 1,
        notEvaluated: [aPokerStudent({ id: 'a2', name: 'Ana' })],
        results: [
          {
            student: aPokerStudent({ id: 'a1', name: 'Bia' }),
            average: 8,
            finalGrade: 8,
            adjusted: false,
          },
        ],
      }),
    });
    const controller = new PlanningPokerController(
      start,
      getState,
      getAvailability,
      reorder,
      close,
    );
    return { controller, start, getState, reorder, close };
  };

  it('starts a poker using the requested order mapping its state', async () => {
    const { controller, start } = setup();
    await expect(
      controller.start('s1', { ordem: PokerOrderPayload.SEQUENCIAL, anonimo: true }, 't1'),
    ).resolves.toMatchObject({
      pokerId: 'p1',
      ordem: PokerOrderPayload.SEQUENCIAL,
      anonimo: false,
    });
    expect(start.execute).toHaveBeenCalledWith({
      sessionId: 's1',
      tutorId: 't1',
      anonymous: true,
      order: PokerOrder.SEQUENTIAL,
    });
  });

  it('maps the tutor state for a tutor', async () => {
    const { controller, getState } = setup();
    const tutor = { id: 't1', type: UserType.TUTOR };
    getState.execute.mockResolvedValue({ audience: 'TUTOR', state: tutorState });
    await expect(controller.state('s1', tutor)).resolves.toMatchObject({ pokerId: 'p1' });
    expect(getState.execute).toHaveBeenCalledWith('s1', tutor);
  });

  it('maps the student state for a student', async () => {
    const { controller, getState } = setup();
    const student = { id: 'a1', type: UserType.STUDENT };
    getState.execute.mockResolvedValue({ audience: 'STUDENT', state: aStudentState({ poker }) });
    await expect(controller.state('s1', student)).resolves.toMatchObject({ pokerId: 'p1' });
    expect(getState.execute).toHaveBeenCalledWith('s1', student);
  });

  it('maps the availability response', async () => {
    const { controller } = setup();
    await expect(controller.availability('s1', 't1')).resolves.toEqual({
      disponivel: true,
      motivo: null,
      presentes: 3,
      pokerAbertoId: 'p1',
    });
  });

  it('reorders the queue returning the saved order', async () => {
    const { controller, reorder } = setup();
    await expect(controller.reorder('s1', { fila: ['a1', 'a2'] }, 't1')).resolves.toEqual({
      fila: ['a1', 'a2'],
    });
    expect(reorder.execute).toHaveBeenCalledWith({
      sessionId: 's1',
      tutorId: 't1',
      queue: ['a1', 'a2'],
    });
  });

  it('closes the poker mapping evaluated with pending students', async () => {
    const { controller, close } = setup();
    await expect(controller.close('s1', 't1')).resolves.toEqual({
      avaliados: 1,
      naoAvaliados: [{ alunoId: 'a2', nome: 'Ana' }],
      resultados: [{ alunoId: 'a1', nome: 'Bia', notaFinal: 8, ajustada: false }],
    });
    expect(close.execute).toHaveBeenCalledWith('s1', 't1');
  });
});
