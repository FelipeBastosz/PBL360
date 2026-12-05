import type { SessionAccessService } from '@/sessions/application/services/session-access.service';
import type { SessionRepository } from '@/sessions/domain/repositories/session.repository';
import { PokerBlockReason } from '../services/poker-start-policy';
import { aPoker, pokerRepositoryDouble } from '../../testing/poker-fixtures';
import { stubOf } from '../../testing/poker-doubles';
import { GetPlanningPokerAvailabilityUseCase } from './get-planning-poker-availability.use-case';

describe('GetPlanningPokerAvailabilityUseCase', () => {
  const session = { id: 's1', selfEvalReleased: false, peerEvalReleased: false };

  const setup = (rollCallSaved: boolean, presentStudents: number) => {
    const access = stubOf<SessionAccessService>({
      assertTutorCanAccessSessionById: jest.fn().mockResolvedValue({ session }),
    });
    const sessions = stubOf<SessionRepository>({
      countReleaseSubmissions: jest.fn().mockResolvedValue({
        rollCallSaved,
        presentStudents,
        tutorSubmitted: 0,
        selfSubmitted: 0,
        peerSubmitted: 0,
      }),
    });
    const pokers = pokerRepositoryDouble();
    const useCase = new GetPlanningPokerAvailabilityUseCase(access, sessions, pokers);
    return { useCase, sessions, pokers };
  };

  it('reports an open poker as available with the present students count', async () => {
    const { useCase, sessions, pokers } = setup(true, 3);
    pokers.findOpenBySession.mockResolvedValue(aPoker({ id: 'p1' }));
    await expect(useCase.execute('s1', 't1')).resolves.toEqual({
      blockReason: null,
      presentStudents: 3,
      openPokerId: 'p1',
    });
    expect(sessions.countReleaseSubmissions).toHaveBeenCalledWith('s1');
    expect(pokers.findOpenBySession).toHaveBeenCalledWith('s1');
  });

  it('returns the policy block when no poker is open', async () => {
    const { useCase, pokers } = setup(false, 0);
    pokers.findOpenBySession.mockResolvedValue(null);
    await expect(useCase.execute('s1', 't1')).resolves.toEqual({
      blockReason: PokerBlockReason.ROLL_CALL_MISSING,
      presentStudents: 0,
      openPokerId: null,
    });
  });
});
