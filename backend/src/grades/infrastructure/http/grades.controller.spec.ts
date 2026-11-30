import { GradesController } from './grades.controller';
import type { GetProblemGradesUseCase } from '../../application/use-cases/get-problem-grades.use-case';

describe('GradesController', () => {
  it('fetches problem grades using the room, problem and tutor ids', async () => {
    const response = { students: [] };
    const getGrades = {
      execute: jest.fn().mockResolvedValue(response),
    } as jest.Mocked<GetProblemGradesUseCase>;
    const controller = new GradesController(getGrades);
    await expect(controller.get('r1', 'p1', 't1')).resolves.toBe(response);
    expect(getGrades.execute).toHaveBeenCalledWith({
      roomId: 'r1',
      problemId: 'p1',
      tutorId: 't1',
    });
  });
});
