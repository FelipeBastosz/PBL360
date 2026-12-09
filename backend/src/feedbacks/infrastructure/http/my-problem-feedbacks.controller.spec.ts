import { MyProblemFeedbacksController } from './my-problem-feedbacks.controller';

import { stub } from '@/shared/testing/stub';
describe('MyProblemFeedbacksController', () => {
  it('returns the authenticated student problem feedbacks', async () => {
    const result = { finalScore: 8, individual: null, general: null, sessions: [] };
    const getFeedbacks = { execute: jest.fn().mockResolvedValue(result) };
    const controller = new MyProblemFeedbacksController(stub(getFeedbacks));
    await expect(controller.get('r1', 'p1', 's1')).resolves.toEqual({
      notaFinal: 8,
      feedbacks: [],
      geral: null,
      sessoes: [],
    });
    expect(getFeedbacks.execute).toHaveBeenCalledWith('r1', 'p1', 's1');
  });
});
