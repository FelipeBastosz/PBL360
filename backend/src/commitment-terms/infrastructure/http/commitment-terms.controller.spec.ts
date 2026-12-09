import { CommitmentTermsController } from './commitment-terms.controller';

import { stub } from '@/shared/testing/stub';
describe('CommitmentTermsController', () => {
  it('returns the current term in the public API shape', async () => {
    const term = { version: '1.2', title: 'Termo PBL360', content: 'Texto vigente' };
    const getCurrentTerm = { execute: jest.fn().mockResolvedValue(term) };
    const controller = new CommitmentTermsController(stub(getCurrentTerm));

    await expect(controller.getCurrent()).resolves.toEqual({
      versao: '1.2',
      titulo: 'Termo PBL360',
      texto: 'Texto vigente',
    });
    expect(getCurrentTerm.execute).toHaveBeenCalledTimes(1);
  });
});
