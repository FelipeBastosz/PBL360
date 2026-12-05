import { ConflictError } from '@/shared/errors/application.error';
import {
  aPoker,
  aRound,
  publisherDouble,
  roundRepositoryDouble,
} from '../../testing/poker-fixtures';
import { stubOf } from '../../testing/poker-doubles';
import type { PokerContextService } from '../services/poker-context.service';
import { CancelPokerRoundUseCase } from './cancel-poker-round.use-case';

describe('CancelPokerRoundUseCase', () => {
  const input = { sessionId: 's1', tutorId: 't1', roundId: 'r1' };
  const poker = aPoker({ sessionId: 's1', queue: [] });
  const round = aRound({ id: 'r1', studentId: 'u1' });

  const setup = (cancelled: boolean) => {
    const context = stubOf<PokerContextService>({
      roundForTutor: jest.fn().mockResolvedValue({ poker, round }),
    });
    const rounds = roundRepositoryDouble();
    rounds.cancel.mockResolvedValue(cancelled);
    const events = publisherDouble();
    const useCase = new CancelPokerRoundUseCase(context, rounds, events);
    return { useCase, context, rounds, events };
  };

  it('cancels an open round putting its student back at the queue head', async () => {
    const { useCase, context, rounds } = setup(true);
    await expect(useCase.execute(input)).resolves.toBeUndefined();
    expect(context.roundForTutor).toHaveBeenCalledWith(input);
    expect(rounds.cancel).toHaveBeenCalledWith(round, ['u1']);
  });

  it('publishes the round cancelled event', async () => {
    const { useCase, events } = setup(true);
    await useCase.execute(input);
    expect(events.publish.mock.calls).toEqual([['s1', { type: 'ROUND_CANCELLED', roundId: 'r1' }]]);
  });

  it('rejects cancellation after a round has been decided', async () => {
    const { useCase, events } = setup(false);
    await expect(useCase.execute(input)).rejects.toThrow(
      new ConflictError('A rodada já foi decidida.'),
    );
    expect(events.publish).not.toHaveBeenCalled();
  });
});
