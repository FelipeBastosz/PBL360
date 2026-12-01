import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { UserType } from '@/users/domain/enums/user-type.enum';
import { SessionGeneralEvaluationsController } from './session-general-evaluations.controller';

import { stub } from '@/shared/testing/stub';
describe('SessionGeneralEvaluationsController', () => {
  const member = { id: 't1', type: UserType.TUTOR };
  const record = {
    id: 'e1',
    text: 'Orientação geral',
    author: { id: 't1', name: 'Tutor' },
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
  };

  const createResponse = () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    return { response: { status } as unknown as Response, status, json };
  };

  it('maps all general evaluations for a session', async () => {
    const get = { execute: jest.fn().mockResolvedValue([record]) };
    const controller = new SessionGeneralEvaluationsController(stub(get), stub({}));

    await expect(controller.get('sess1', member)).resolves.toEqual([
      {
        id: 'e1',
        texto: 'Orientação geral',
        autor: { id: 't1', nome: 'Tutor' },
        criadoEm: record.createdAt,
        editadoEm: record.updatedAt,
      },
    ]);
    expect(get.execute).toHaveBeenCalledWith('sess1', member);
  });

  it('saves text using the authenticated member identity and type', async () => {
    const save = { execute: jest.fn().mockResolvedValue(record) };
    const controller = new SessionGeneralEvaluationsController(stub({}), stub(save));
    const { response, status, json } = createResponse();

    await controller.save('sess1', { texto: 'Orientação geral' }, member, response);

    expect(save.execute).toHaveBeenCalledWith('sess1', 'Orientação geral', 't1', UserType.TUTOR);
    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(json).toHaveBeenCalledWith({
      id: 'e1',
      texto: 'Orientação geral',
      autor: { id: 't1', nome: 'Tutor' },
      criadoEm: record.createdAt,
      editadoEm: record.updatedAt,
    });
  });

  it('sends JSON null when saving empty text removes the evaluation', async () => {
    const save = { execute: jest.fn().mockResolvedValue(null) };
    const controller = new SessionGeneralEvaluationsController(stub({}), stub(save));
    const { response, status, json } = createResponse();

    await controller.save('sess1', { texto: '' }, member, response);

    expect(save.execute).toHaveBeenCalledWith('sess1', '', 't1', UserType.TUTOR);
    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(json).toHaveBeenCalledWith(null);
  });
});
