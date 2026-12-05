import { SelfAssessmentAdjustmentsController } from './self-assessment-adjustments.controller';

import { stub } from '@/shared/testing/stub';
describe('SelfAssessmentAdjustmentsController', () => {
  it('creates an adjustment with session, student, author and request values', async () => {
    const createdAt = new Date('2026-02-01T00:00:00Z');
    const adjustment = {
      originalScore: 6,
      currentScore: 8,
      adjustment: {
        previousValue: 6,
        newValue: 8,
        justification: 'Correção validada',
        authorId: 't1',
        authorName: 'Tutor',
        createdAt,
      },
    };
    const create = { execute: jest.fn().mockResolvedValue(adjustment) };
    const controller = new SelfAssessmentAdjustmentsController(stub(create), stub({}));
    const dto = { novaNota: 8, justificativa: 'Correção validada', tipo: 'NOTA' };

    await expect(controller.create('sess1', 's1', 't1', dto)).resolves.toMatchObject({
      alunoId: 's1',
      notaOriginal: 6,
      notaVigente: 8,
      ajuste: { valorNovo: 8, autorId: 't1' },
    });
    expect(create.execute).toHaveBeenCalledWith({
      sessionId: 'sess1',
      studentId: 's1',
      authorId: 't1',
      newScore: 8,
      justification: 'Correção validada',
      tipo: 'NOTA',
    });
  });

  it('filters adjustment history by type for the requesting tutor', async () => {
    const history = { originalScore: 6, currentScore: 8, adjustments: [] };
    const list = { execute: jest.fn().mockResolvedValue(history) };
    const controller = new SelfAssessmentAdjustmentsController(stub({}), stub(list));

    await expect(controller.list('sess1', 's1', 't1', stub({ tipo: 'NOTA' }))).resolves.toEqual({
      notaOriginal: 6,
      notaVigente: 8,
      ajustes: [],
    });
    expect(list.execute).toHaveBeenCalledWith('sess1', 's1', 't1', 'NOTA');
  });
});
