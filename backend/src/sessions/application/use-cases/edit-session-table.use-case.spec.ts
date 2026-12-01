import {
  ConflictError,
  ForbiddenError,
  UnprocessableEntityError,
} from '@/shared/errors/application.error';
import type {
  SessionTableEditingRepository,
  SessionTableEditPlan,
  TableEditScope,
} from '../../domain/repositories/session-table-editing.repository';
import { tableEditContext, tableEditInput } from '../../testing/session-table-editing.fixture';
import { EditSessionTableUseCase } from './edit-session-table.use-case';

type EditInput = ReturnType<typeof tableEditInput>;
type Mutation = (input: EditInput) => void;

const renameBeforeOccurrence: Mutation = (input) => {
  input.name = 'Novo barema';
  input.criteria[0]!.name = 'Autonomia';
};
const keepInput: Mutation = () => undefined;

describe('EditSessionTableUseCase', () => {
  function setup(occurred = false) {
    const context = tableEditContext(occurred);
    let plan: SessionTableEditPlan | undefined;
    const repository: SessionTableEditingRepository = {
      getContext: jest.fn().mockResolvedValue(context),
      edit: jest.fn((_input, prepare) =>
        Promise.resolve().then(() => {
          plan = prepare(context);
          return { table: plan.table, sessions: plan.sessions };
        }),
      ),
    };
    return { context, useCase: new EditSessionTableUseCase(repository), plan: () => plan! };
  }

  it.each<[boolean, TableEditScope, Mutation, string, string[], string | null]>([
    [false, 'SESSAO', renameBeforeOccurrence, 'Novo barema — P1S2', ['session'], 'room'],
    [false, 'TODAS', renameBeforeOccurrence, 'Novo barema', ['session', 'other'], null],
    [true, 'SESSAO', keepInput, 'Barema — P1S2', ['session'], 'room'],
    [true, 'TODAS', keepInput, 'Barema', ['session', 'other'], null],
  ])(
    'applies the correct scope when occurred=%s and scope=%s',
    async (occurred, scope, mutate, name, sessionIds, roomId) => {
      const { useCase, plan, context } = setup(occurred);
      const input = tableEditInput(scope);
      mutate(input);
      await useCase.execute(input);
      expect(plan().copy).toBe(scope === 'SESSAO');
      expect(plan().sessions.map((session) => session.sessionId)).toEqual(sessionIds);
      expect(plan().table.criteria.map((criterion) => criterion.weight)).toEqual([8, 2]);
      expect(plan().table.name).toBe(name);
      expect(plan().table.roomId).toBe(roomId);
      expect(context.table.criteria[0]!.weight).toBe(5);
      expect(context.table.name).toBe('Barema');
    },
  );

  it('uses the state read inside the transaction even if the preceding permission query allowed full editing', async () => {
    const { useCase, context } = setup(false);
    context.sessions[1]!.hasOccurred = true;
    await expect(useCase.execute({ ...tableEditInput(), name: 'Changed' })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it.each(['SESSAO', 'TODAS'] as const)(
    'accepts only IDs and weights in restricted %s edits',
    async (scope) => {
      const { useCase, plan } = setup(true);
      const input = tableEditInput(scope);
      input.criteria = [
        { id: 'criterion-1', weight: 2 },
        { id: 'criterion-0', weight: 8 },
      ];
      await useCase.execute(input);
      expect(plan().table.criteria.map((criterion) => criterion.orderIndex)).toEqual([2, 1]);
      expect(plan().table.criteria.map((criterion) => criterion.name)).toEqual([
        'Postura',
        'Participação',
      ]);
    },
  );

  it.each<[string, Mutation]>([
    [
      'name',
      (input) => {
        input.name = 'Barema';
      },
    ],
    [
      'criterionName',
      (input) => {
        input.criteria[0]!.name = 'Novo';
      },
    ],
    [
      'add',
      (input) => {
        input.criteria.push({ name: 'Novo', weight: 0 });
      },
    ],
    [
      'remove',
      (input) => {
        input.criteria.pop();
      },
    ],
    [
      'missingId',
      (input) => {
        delete input.criteria[0]!.id;
      },
    ],
  ])('rejects a restricted %s change', async (_kind, mutate) => {
    const { useCase } = setup(true);
    const input = tableEditInput('SESSAO');
    mutate(input);
    await expect(useCase.execute(input)).rejects.toBeInstanceOf(ConflictError);
  });

  it('permits adding and removing criteria before any session has occurred', async () => {
    const { useCase, plan } = setup();
    const input = tableEditInput();
    input.criteria[1] = { name: 'Evolução', weight: 2 };
    await useCase.execute(input);
    expect(plan().table.criteria[0]!.id).toBe('criterion-0');
    expect(plan().table.criteria[1]!.id).toBeUndefined();
    expect(plan().table.criteria[1]!.name).toBe('Evolução');
  });

  it('rejects editing a system default in the TODAS scope', async () => {
    const { useCase, context } = setup(false);
    context.table.isDefault = true;
    await expect(useCase.execute(tableEditInput('TODAS'))).rejects.toThrow(ForbiddenError);
  });

  it('allows an independent session copy of a system default', async () => {
    const { useCase, context, plan } = setup(false);
    context.table.isDefault = true;
    context.table.tutorId = null;
    await useCase.execute(tableEditInput('SESSAO'));
    expect(plan().copy).toBe(true);
    expect(plan().table.isDefault).toBe(false);
  });

  it('keeps copied names within the database limit', async () => {
    const { useCase, context, plan } = setup();
    context.session.label = 'S'.repeat(120);
    await useCase.execute({ ...tableEditInput('SESSAO'), name: 'T'.repeat(120) });
    expect(plan().table.name.length).toBeLessThanOrEqual(120);
    expect(plan().table.name).toContain(' — ');
  });

  it.each([-1, 11, NaN, Infinity, 8.001])('rejects an invalid weight of %s', async (weight) => {
    const { useCase } = setup();
    const input = tableEditInput();
    input.criteria[0]!.weight = weight;
    await expect(useCase.execute(input)).rejects.toBeInstanceOf(UnprocessableEntityError);
  });

  it.each<[string, Mutation]>([
    [
      'duplicate',
      (input) => {
        input.criteria[1]!.id = input.criteria[0]!.id;
      },
    ],
    [
      'foreign',
      (input) => {
        input.criteria[1]!.id = 'foreign';
      },
    ],
    [
      'empty',
      (input) => {
        input.criteria = [];
      },
    ],
    [
      'sum',
      (input) => {
        input.criteria[0]!.weight = 7;
      },
    ],
    [
      'missingName',
      (input) => {
        delete input.criteria[0]!.name;
      },
    ],
  ])('rejects %s criteria', async (_kind, mutate) => {
    const { useCase } = setup();
    const input = tableEditInput();
    mutate(input);
    await expect(useCase.execute(input)).rejects.toBeInstanceOf(UnprocessableEntityError);
  });

  it('requires access to every affected room for TODAS', async () => {
    const { useCase, context } = setup();
    context.sessions[1]!.canAccess = false;
    await expect(useCase.execute(tableEditInput())).rejects.toBeInstanceOf(ForbiddenError);
    await expect(useCase.execute(tableEditInput('SESSAO'))).resolves.toBeDefined();
  });

  it('does not let another room grant access to the current session', async () => {
    const { useCase, context } = setup();
    context.session.canAccess = false;
    await expect(useCase.execute(tableEditInput('SESSAO'))).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects an empty or overly long table name', async () => {
    const { useCase } = setup();
    await expect(
      useCase.execute({ ...tableEditInput('TODAS'), name: '   ' }),
    ).rejects.toBeInstanceOf(UnprocessableEntityError);
    await expect(
      useCase.execute({ ...tableEditInput('TODAS'), name: 'A'.repeat(121) }),
    ).rejects.toBeInstanceOf(UnprocessableEntityError);
  });
});
