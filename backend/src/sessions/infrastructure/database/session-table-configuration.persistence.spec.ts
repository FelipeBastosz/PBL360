import { ConflictError, UnprocessableEntityError } from '@/shared/errors/application.error';
import { dataSourceOf, routedManager, type SqlRoute } from '@/shared/testing/sql-router';
import {
  updateSessionTable,
  type SessionConfigRow,
} from './session-table-configuration.persistence';

describe('updateSessionTable', () => {
  const current: SessionConfigRow = {
    id: 'session-1',
    problemId: 'problem-1',
    orderIndex: 1,
    title: 'Sessão 1',
  };
  const second: SessionConfigRow = {
    id: 'session-2',
    problemId: 'problem-1',
    orderIndex: 2,
    title: 'Sessão 2',
  };
  const visibleTable = [{ id: 'table-2', name: 'Nova tabela', isDefault: false }];
  const copiedTable = [{ id: 'copied-table', name: 'Nova tabela', isDefault: false }];
  const exists = (value: boolean) => [{ exists: value }];

  const tableRoutes = (overrides: SqlRoute[] = []): SqlRoute[] => [
    ...overrides,
    ['FROM performance_tables pt', visibleTable],
    ['FROM performance_criteria', exists(true)],
    ['INSERT INTO performance_tables', copiedTable],
    ['FROM sessions', [current]],
    ['FROM evaluations', exists(true)],
  ];

  const update = (manager: ReturnType<typeof routedManager>, tableId: string, explicit: boolean) =>
    updateSessionTable(dataSourceOf(manager), current, tableId, 'room-1', 'tutor-1', explicit);

  it('blocks a table change when the current session has a submitted tutor evaluation', async () => {
    const manager = routedManager(tableRoutes());

    await expect(update(manager, 'table-2', false)).rejects.toBeInstanceOf(ConflictError);
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining('UPDATE sessions SET performance_table_id'),
      expect.anything(),
    );
  });

  it('records the explicit table choice and skips following submitted sessions', async () => {
    let submittedCheck = 0;
    const manager = routedManager([
      ['FROM performance_tables pt', visibleTable],
      ['FROM performance_criteria', exists(true)],
      ['INSERT INTO performance_tables', copiedTable],
      ['FROM sessions', [current, second]],
      ['FROM evaluations', () => exists((submittedCheck += 1) === 3)],
      ['FROM session_evaluation_configs', exists(true)],
    ]);

    await expect(update(manager, 'table-2', true)).resolves.toEqual({
      sessoesAtualizadas: [{ sessaoId: 'session-1', rotulo: 'Sessão 1' }],
      sessoesIgnoradas: [
        { sessaoId: 'session-2', rotulo: 'Sessão 2', motivo: 'AVALIACAO_ENVIADA' },
      ],
    });
    expect(manager.query).toHaveBeenCalledWith(
      'UPDATE sessions SET performance_table_id = $2, uses_default_table = FALSE WHERE id = $1;',
      ['session-1', 'copied-table'],
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE session_evaluation_configs'),
      ['session-1', 'copied-table', 'Nova tabela'],
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE evaluations SET performance_table_id'),
      ['session-1', 'copied-table'],
    );
  });

  it('rejects a table that is not visible to the room', async () => {
    const manager = routedManager();

    await expect(update(manager, 'missing-table', false)).rejects.toBeInstanceOf(
      UnprocessableEntityError,
    );
  });

  it('rejects a visible table without active criteria', async () => {
    const manager = routedManager([
      ['FROM performance_tables pt', visibleTable],
      ['FROM performance_criteria', []],
    ]);

    await expect(update(manager, 'table-2', false)).rejects.toBeInstanceOf(
      UnprocessableEntityError,
    );
  });

  it('updates the session table without rebuilding a missing evaluation snapshot', async () => {
    let submittedChecks = 0;
    const manager = routedManager([
      ['FROM performance_tables pt', visibleTable],
      ['FROM performance_criteria', exists(true)],
      ['INSERT INTO performance_tables', copiedTable],
      ['FROM sessions', [current]],
      ['FROM evaluations', () => ((submittedChecks += 1), exists(false))],
      ['FROM session_evaluation_configs', exists(false)],
    ]);

    await expect(update(manager, 'table-2', false)).resolves.toMatchObject({
      sessoesAtualizadas: [{ sessaoId: 'session-1', rotulo: 'Sessão 1' }],
      sessoesIgnoradas: [],
    });
    expect(submittedChecks).toBe(2);
    expect(manager.query).toHaveBeenCalledWith(
      'UPDATE sessions SET performance_table_id = $2, uses_default_table = FALSE WHERE id = $1;',
      ['session-1', 'copied-table'],
    );
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining('UPDATE session_evaluation_configs'),
      expect.anything(),
    );
  });
});
