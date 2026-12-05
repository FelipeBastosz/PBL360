import { PokerDecisionPayload } from '../../application/dtos/planning-poker-request.dto';
import type { CancelPokerRoundUseCase } from '../../application/use-cases/cancel-poker-round.use-case';
import type { CastPokerVoteUseCase } from '../../application/use-cases/cast-poker-vote.use-case';
import type { DecidePokerRoundUseCase } from '../../application/use-cases/decide-poker-round.use-case';
import type { OpenPokerRoundUseCase } from '../../application/use-cases/open-poker-round.use-case';
import type { RestartPokerVotingUseCase } from '../../application/use-cases/restart-poker-voting.use-case';
import type { RevealPokerRoundUseCase } from '../../application/use-cases/reveal-poker-round.use-case';
import { stubOf } from '../../testing/poker-doubles';
import { aPokerStudent, aRoundView } from '../../testing/poker-view-fixtures';
import { PokerRoundsController } from './poker-rounds.controller';

describe('PokerRoundsController', () => {
  const ref = { sessionId: 's1', tutorId: 't1', roundId: 'r1' };
  const round = aRoundView({
    roundId: 'r1',
    number: 2,
    evaluated: aPokerStudent({ id: 'a1' }),
    expectedVoters: 2,
  });

  const setup = () => {
    const open = stubOf<OpenPokerRoundUseCase>({ execute: jest.fn().mockResolvedValue(round) });
    const cancel = stubOf<CancelPokerRoundUseCase>({
      execute: jest.fn().mockResolvedValue(undefined),
    });
    const vote = stubOf<CastPokerVoteUseCase>({ execute: jest.fn().mockResolvedValue(8.5) });
    const reveal = stubOf<RevealPokerRoundUseCase>({
      execute: jest.fn().mockResolvedValue({ votes: [], average: 7, totalVotes: 2, missing: 0 }),
    });
    const restart = stubOf<RestartPokerVotingUseCase>({
      execute: jest.fn().mockResolvedValue(round),
    });
    const decide = stubOf<DecidePokerRoundUseCase>({
      execute: jest.fn().mockResolvedValue({
        studentId: 'a1',
        average: 7,
        decision: {
          finalGrade: 7,
          adjusted: false,
          justification: null,
          decidedBy: 't1',
          decidedAt: new Date('2026-01-02T03:04:05Z'),
        },
      }),
    });
    const controller = new PokerRoundsController(open, cancel, vote, reveal, restart, decide);
    return { controller, open, cancel, vote, reveal, restart, decide };
  };

  it('opens a round for the selected student', async () => {
    const { controller, open } = setup();
    await expect(controller.open('s1', { alunoId: 'a1' }, 't1')).resolves.toMatchObject({
      rodadaId: 'r1',
      status: 'VOTANDO',
    });
    expect(open.execute).toHaveBeenCalledWith({ sessionId: 's1', tutorId: 't1', studentId: 'a1' });
  });

  it('opens a round for the next student when none is selected', async () => {
    const { controller, open } = setup();
    await expect(controller.open('s1', {}, 't1')).resolves.toMatchObject({ rodadaId: 'r1' });
    expect(open.execute).toHaveBeenCalledWith({ sessionId: 's1', tutorId: 't1', studentId: null });
  });

  it('cancels a round for the tutor', async () => {
    const { controller, cancel } = setup();
    await expect(controller.cancel('s1', 'r1', 't1')).resolves.toBeUndefined();
    expect(cancel.execute).toHaveBeenCalledWith(ref);
  });

  it('records a student vote', async () => {
    const { controller, vote } = setup();
    await expect(controller.vote('s1', 'r1', { nota: 8.5 }, 'a2')).resolves.toEqual({
      votou: true,
      nota: 8.5,
    });
    expect(vote.execute).toHaveBeenCalledWith({
      sessionId: 's1',
      roundId: 'r1',
      studentId: 'a2',
      score: 8.5,
    });
  });

  it('reveals the round votes', async () => {
    const { controller, reveal } = setup();
    await expect(controller.reveal('s1', 'r1', 't1')).resolves.toEqual({
      votos: [],
      media: 7,
      totalVotos: 2,
      faltaram: 0,
    });
    expect(reveal.execute).toHaveBeenCalledWith(ref);
  });

  it('restarts the round voting', async () => {
    const { controller, restart } = setup();
    await expect(controller.revote('s1', 'r1', 't1')).resolves.toMatchObject({ rodadaId: 'r1' });
    expect(restart.execute).toHaveBeenCalledWith(ref);
  });

  it('decides the round accepting the average', async () => {
    const { controller, decide } = setup();
    await expect(
      controller.decide('s1', 'r1', { acao: PokerDecisionPayload.ACEITAR }, 't1'),
    ).resolves.toEqual({
      alunoId: 'a1',
      media: 7,
      notaFinal: 7,
      ajustada: false,
      decididoPor: 't1',
      decididoEm: new Date('2026-01-02T03:04:05Z'),
    });
    expect(decide.execute).toHaveBeenCalledWith({ ...ref, action: { type: 'ACCEPT' } });
  });
});
