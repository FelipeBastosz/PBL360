import type { SessionAccessService } from '@/sessions/application/services/session-access.service';
import { EvaluationStatus } from '../../domain/enums/evaluation-status.enum';
import { GetSelfAssessmentUseCase } from './get-self-assessment.use-case';

import { stub } from '@/shared/testing/stub';
describe('GetSelfAssessmentUseCase', () => {
  const now = new Date('2026-10-10T12:00:00.000Z');
  const access = {
    session: { selfEvalReleased: true, selfEvalDeadline: null },
    problem: { id: 'problem-1' },
    roomId: 'room-1',
  };
  const sessionAccess = { assertMemberCanAccessSession: jest.fn() };
  const evaluations = {
    getSelfAssessment: jest.fn(),
    isStudentParticipating: jest.fn(),
    isRollCallRecorded: jest.fn(),
  };
  let useCase: GetSelfAssessmentUseCase;

  beforeEach(() => {
    jest.resetAllMocks();
    sessionAccess.assertMemberCanAccessSession.mockResolvedValue(access);
    evaluations.getSelfAssessment.mockResolvedValue({
      config: {
        criteria: [{ id: 'criterion-1', name: 'Participação', weight: 10, orderIndex: 1 }],
      },
      evaluation: {
        status: EvaluationStatus.DRAFT,
        submittedAt: null,
        items: [{ criterionId: 'criterion-1', score: 7 }],
      },
      adjustments: [],
    });
    evaluations.isStudentParticipating.mockResolvedValue(true);
    evaluations.isRollCallRecorded.mockResolvedValue(true);
    useCase = new GetSelfAssessmentUseCase(
      sessionAccess as unknown as SessionAccessService,
      stub(evaluations),
    );
  });

  it('returns the student assessment and draft items', async () => {
    await expect(useCase.execute('session-1', 'student-1', now)).resolves.toMatchObject({
      status: 'RASCUNHO',
      criteria: [{ id: 'criterion-1', name: 'Participação' }],
      items: [{ criterionId: 'criterion-1', score: 7 }],
      participated: true,
    });
    expect(sessionAccess.assertMemberCanAccessSession).toHaveBeenCalledWith('session-1', {
      id: 'student-1',
      type: 'STUDENT',
    });
  });

  it('reports non-participating students as unavailable for self-assessment', async () => {
    evaluations.isStudentParticipating.mockResolvedValue(false);

    await expect(useCase.execute('session-1', 'student-1', now)).resolves.toMatchObject({
      status: 'NAO_PARTICIPOU',
      participated: false,
    });
  });

  it('leaves participation unknown while the roll call was not recorded', async () => {
    evaluations.isStudentParticipating.mockResolvedValue(false);
    evaluations.isRollCallRecorded.mockResolvedValue(false);

    await expect(useCase.execute('session-1', 'student-1', now)).resolves.toMatchObject({
      participated: null,
    });
  });

  it('handles a missing evaluation and uses the current time by default', async () => {
    evaluations.getSelfAssessment.mockResolvedValue({
      config: { criteria: [] },
      evaluation: null,
      adjustments: [],
    });

    await expect(useCase.execute('session-1', 'student-1')).resolves.toMatchObject({
      status: 'PENDENTE',
      submittedAt: null,
      items: [],
    });
  });
});
