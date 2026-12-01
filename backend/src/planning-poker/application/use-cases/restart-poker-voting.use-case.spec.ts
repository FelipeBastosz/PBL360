import { PokerRoundStatus } from '../../domain/entities/poker-round';
import { ConflictError } from '@/shared/errors/application.error';
import {
  aPoker,
  aRound,
  publisherDouble,
  roundRepositoryDouble,
} from '../../testing/poker-fixtures';
import { stubOf } from '../../testing/poker-doubles';
import { aRoundView } from '../../testing/poker-view-fixtures';
import type { PokerContextService } from '../services/poker-context.service';
import type { PokerStateService } from '../services/poker-state.service';
import { RestartPokerVotingUseCase } from './restart-poker-voting.use-case';

describe('RestartPokerVotingUseCase', () => {
  const input = { sessionId: 's1', tutorId: 't1', roundId: 'r1' };
  const poker = aPoker({ id: 'p1', sessionId: 's1', anonymous: false });
  const round = aRound({
    id: 'r1',
    pokerId: 'p1',
    studentId: 's2',
    number: 2,
    status: PokerRoundStatus.REVEALED,
    seats: [
      { seat: 1, studentId: 's1' },
      { seat: 2, studentId: 's2' },
    ],
    average: 8,
    decision: null,
  });
  const view = aRoundView({ roundId: 'r1', status: PokerRoundStatus.VOTING });

  const setup = (restarted: boolean) => {
    const context = stubOf<PokerContextService>({
      roundForTutor: jest.fn().mockResolvedValue({ poker, round }),
    });
    const state = stubOf<PokerStateService>({ roundView: jest.fn().mockResolvedValue(view) });
    const rounds = roundRepositoryDouble();
    rounds.restart.mockResolvedValue(restarted);
    const events = publisherDouble();
    const useCase = new RestartPokerVotingUseCase(context, state, rounds, events);
    return { useCase, state, rounds, events };
  };

  it('restarts the round with the drawn voting order returning the view', async () => {
    const { useCase, rounds } = setup(true);
    await expect(useCase.execute(input)).resolves.toBe(view);
    expect(rounds.restart).toHaveBeenCalledWith('r1', [
      { seat: 1, studentId: 's1' },
      { seat: 2, studentId: 's2' },
    ]);
  });

  it('builds the view from the round reset to voting without average', async () => {
    const { useCase, state } = setup(true);
    await useCase.execute(input);
    expect(state.roundView.mock.calls).toEqual([
      [poker, expect.objectContaining({ status: PokerRoundStatus.VOTING, average: null })],
    ]);
  });

  it('publishes the reopened round', async () => {
    const { useCase, events } = setup(true);
    await useCase.execute(input);
    expect(events.publish.mock.calls).toEqual([['s1', { type: 'ROUND_OPENED', round: view }]]);
  });

  it('rejects restarting a round that is not revealed or already decided', async () => {
    const { useCase, events } = setup(false);
    await expect(useCase.execute(input)).rejects.toThrow(
      new ConflictError('Só é possível votar novamente depois de revelar e antes de decidir.'),
    );
    expect(events.publish).not.toHaveBeenCalled();
  });
});
