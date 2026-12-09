import { ForbiddenError } from '@/shared/errors/application.error';
import type { SessionTableEditingRepository } from '../../domain/repositories/session-table-editing.repository';
import { WEIGHTS_ONLY_REASON } from '../../domain/services/session-table-editing-policy';
import { tableEditContext } from '../../testing/session-table-editing.fixture';
import { GetSessionTableEditPermissionsUseCase } from './get-session-table-edit-permissions.use-case';

describe('GetSessionTableEditPermissionsUseCase', () => {
  it.each([
    ['allows criteria edits while no session has occurred', false, true, null],
    ['restricts edits to weights once a session has occurred', true, false, WEIGHTS_ONLY_REASON],
  ])('%s', async (_label, occurred, canEditCriteria, reason) => {
    const context = tableEditContext(occurred);
    const repository: SessionTableEditingRepository = {
      getContext: jest.fn().mockResolvedValue(context),
      edit: jest.fn(),
    };
    const result = await new GetSessionTableEditPermissionsUseCase(repository).execute(
      'session',
      'tutor',
    );
    expect(result).toEqual({ canEditCriteria, reason, sessions: context.sessions });
    expect(repository.edit).not.toHaveBeenCalled();
  });

  it('does not expose sessions in unauthorized rooms', async () => {
    const context = tableEditContext();
    context.sessions[1]!.canAccess = false;
    const repository: SessionTableEditingRepository = {
      getContext: jest.fn().mockResolvedValue(context),
      edit: jest.fn(),
    };
    await expect(
      new GetSessionTableEditPermissionsUseCase(repository).execute('session', 'tutor'),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('explains that a system default must be copied even before the session happens', async () => {
    const context = tableEditContext(false);
    context.table.isDefault = true;
    context.table.tutorId = null;
    context.sessions = [context.session];
    const repository: SessionTableEditingRepository = {
      getContext: jest.fn().mockResolvedValue(context),
      edit: jest.fn(),
    };
    const result = await new GetSessionTableEditPermissionsUseCase(repository).execute(
      'session',
      'tutor',
    );
    expect(result.canEditCriteria).toBe(false);
    expect(result.reason).toContain('somente leitura');
    expect(result.sessions).toEqual([context.session]);
  });
});
