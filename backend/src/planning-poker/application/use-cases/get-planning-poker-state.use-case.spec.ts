import { UserType } from '@/users/domain/enums/user-type.enum';
import { aPoker } from '../../testing/poker-fixtures';
import { stubOf } from '../../testing/poker-doubles';
import { aStudentState, aTutorState } from '../../testing/poker-view-fixtures';
import type { PokerContextService } from '../services/poker-context.service';
import type { PokerStateService } from '../services/poker-state.service';
import { GetPlanningPokerStateUseCase } from './get-planning-poker-state.use-case';

describe('GetPlanningPokerStateUseCase', () => {
  const poker = aPoker({ id: 'p1' });
  const tutorState = aTutorState();
  const studentState = aStudentState();

  const setup = () => {
    const context = stubOf<PokerContextService>({ forMember: jest.fn().mockResolvedValue(poker) });
    const state = stubOf<PokerStateService>({
      forTutor: jest.fn().mockResolvedValue(tutorState),
      forStudent: jest.fn().mockResolvedValue(studentState),
    });
    return { useCase: new GetPlanningPokerStateUseCase(context, state), context, state };
  };

  it('builds tutor state for a tutor member', async () => {
    const { useCase, context, state } = setup();
    const tutor = { id: 't1', type: UserType.TUTOR };
    await expect(useCase.execute('s1', tutor)).resolves.toEqual({
      audience: 'TUTOR',
      state: tutorState,
    });
    expect(context.forMember).toHaveBeenCalledWith('s1', tutor);
    expect(state.forTutor).toHaveBeenCalledWith(poker);
    expect(state.forStudent).not.toHaveBeenCalled();
  });

  it('builds the requesting student state for a student member', async () => {
    const { useCase, state } = setup();
    await expect(useCase.execute('s1', { id: 'u1', type: UserType.STUDENT })).resolves.toEqual({
      audience: 'STUDENT',
      state: studentState,
    });
    expect(state.forStudent).toHaveBeenCalledWith(poker, 'u1');
    expect(state.forTutor).not.toHaveBeenCalled();
  });
});
