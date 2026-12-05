import { ConflictError } from '@/shared/errors/application.error';
import { PokerRoundStatus } from '../../domain/entities/poker-round';
import {
  aPoker,
  aRound,
  pokerRepositoryDouble,
  publisherDouble,
  roundRepositoryDouble,
} from '../../testing/poker-fixtures';
import { stubOf } from '../../testing/poker-doubles';
import { aPokerStudent } from '../../testing/poker-view-fixtures';
import type { PokerContextService } from '../services/poker-context.service';
import type { PokerStateService } from '../services/poker-state.service';
import { ClosePlanningPokerUseCase } from './close-planning-poker.use-case';

describe('ClosePlanningPokerUseCase', () => {
  const poker = aPoker({ id: 'p1', sessionId: 's1', queue: ['s3'] });
  const ana = aPokerStudent({ id: 's1', name: 'Ana', initials: 'A', seatNumber: 1 });
  const bia = aPokerStudent({ id: 's2', name: 'Bia', initials: 'B', seatNumber: 2 });
  const students = new Map([
    ['s1', ana],
    ['s2', bia],
  ]);

  const setup = (closed: boolean) => {
    const context = stubOf<PokerContextService>({ forTutor: jest.fn().mockResolvedValue(poker) });
    const state = stubOf<PokerStateService>({ students: jest.fn().mockResolvedValue(students) });
    const pokers = pokerRepositoryDouble();
    pokers.close.mockResolvedValue(closed);
    const rounds = roundRepositoryDouble();
    const events = publisherDouble();
    const useCase = new ClosePlanningPokerUseCase(context, state, pokers, rounds, events);
    return { useCase, rounds, events };
  };

  it('closes the poker reporting which students were evaluated or are still pending', async () => {
    const { useCase, rounds } = setup(true);
    rounds.findDecided.mockResolvedValue([
      aRound({
        studentId: 's1',
        average: 8,
        status: PokerRoundStatus.DECIDED,
        decision: {
          finalGrade: 9,
          adjusted: true,
          justification: null,
          decidedBy: 't1',
          decidedAt: new Date('2026-10-12T10:00:00Z'),
        },
      }),
    ]);
    rounds.findOpen.mockResolvedValue(aRound({ studentId: 's2' }));
    await expect(useCase.execute('s1', 't1')).resolves.toEqual({
      evaluated: 1,
      notEvaluated: [bia],
      results: [{ student: ana, average: 8, finalGrade: 9, adjusted: true }],
    });
  });

  it('publishes the closed event for the session', async () => {
    const { useCase, events } = setup(true);
    await useCase.execute('s1', 't1');
    expect(events.publish.mock.calls).toEqual([['s1', { type: 'CLOSED', pokerId: 'p1' }]]);
  });

  it('rejects a poker that has already been closed', async () => {
    const { useCase, events } = setup(false);
    await expect(useCase.execute('s1', 't1')).rejects.toThrow(
      new ConflictError('O planning poker já foi encerrado.'),
    );
    expect(events.publish).not.toHaveBeenCalled();
  });
});
