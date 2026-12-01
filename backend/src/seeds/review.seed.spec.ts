import type { DataSource, Repository } from 'typeorm';
import { User } from '@/users/domain/entities/user.entity';
import { seedReviewData } from './review.seed';
import { queryParams, routeQuery, rows, type SqlRoute } from './testing/sql-query-double';

const reviewUsers = [
  Object.assign(new User(), { id: 'tutor-carlos', email: 'carlos@uefs.br' }),
  Object.assign(new User(), { id: 'tutor-maria', email: 'maria@uefs.br' }),
  Object.assign(new User(), { id: 'student-ana', email: '20240001@discente.uefs.br' }),
  Object.assign(new User(), { id: 'student-joao', email: '20240002@discente.uefs.br' }),
];

const freshSeedRoutes: SqlRoute[] = [
  ['SELECT id FROM rooms', rows()],
  ['INSERT INTO rooms', rows({ id: 'room-1' })],
  ['FROM performance_tables', rows({ id: 'table-1' })],
  ['SELECT id FROM problems', rows()],
  ['INSERT INTO problems', rows({ id: 'problem-1' })],
  ['SELECT id FROM sessions', rows()],
  ['INSERT INTO sessions', (params) => [{ id: `sess-${String(params[4])}` }]],
  ['INSERT INTO formulas', rows({ id: 'formula-1' })],
  [
    'FROM behavior_tags',
    rows(
      { id: 'tag-1', name: 'Liderança e Proatividade' },
      { id: 'tag-2', name: 'Síntese e Clareza' },
    ),
  ],
  ['SELECT id FROM observations', rows()],
  ['INSERT INTO observations', rows({ id: 'obs-1' })],
  [
    'SELECT s.id AS session_id, pc.id',
    rows(
      { id: 'crit-1', session_id: 'sess-1' },
      { id: 'crit-2', session_id: 'sess-1' },
      { id: 'crit-1', session_id: 'sess-2' },
      { id: 'crit-2', session_id: 'sess-2' },
    ),
  ],
  ['SELECT id FROM feedback', rows()],
];

const alreadySeededRoutes: SqlRoute[] = [
  ['SELECT id FROM rooms', rows({ id: 'existing-room' })],
  ['FROM performance_tables', rows({ id: 'table-1' })],
  ['SELECT id FROM problems', rows({ id: 'existing-problem' })],
  ['SELECT id FROM sessions', rows({ id: 'existing-session' })],
  ['SELECT id FROM formulas', rows({ id: 'formula-1' })],
  ['SELECT id FROM observations', rows({ id: 'obs-1' })],
  ['SELECT id FROM feedback', rows({ id: 'fb-1' })],
];

const roomRoutes: SqlRoute[] = [
  ['SELECT id FROM rooms', rows({ id: 'room-1' })],
  ['INSERT INTO room_tutors', rows()],
  ['INSERT INTO room_students', rows()],
];

describe('review.seed.ts', () => {
  let mockUserRepo: jest.Mocked<Pick<Repository<User>, 'findOneBy'>>;
  let mockDataSource: jest.Mocked<Pick<DataSource, 'getRepository' | 'query'>>;

  beforeEach(() => {
    mockUserRepo = {
      findOneBy: jest.fn(),
    };

    mockDataSource = {
      getRepository: jest.fn().mockReturnValue(mockUserRepo),
      query: jest.fn(),
    };
  });

  const provideReviewUsers = () => {
    reviewUsers.forEach((user) => mockUserRepo.findOneBy.mockResolvedValueOnce(user));
  };

  const useRoutes = (routes: readonly SqlRoute[]) => {
    mockDataSource.query.mockImplementation(routeQuery(routes));
  };

  const seed = (studentEmails?: string[]) =>
    seedReviewData(mockDataSource as unknown as DataSource, studentEmails);

  it('skips seeding if review users do not exist yet', async () => {
    mockUserRepo.findOneBy.mockResolvedValue(null);

    await expect(seed()).resolves.toBeUndefined();

    expect(mockDataSource.query.mock.calls).toEqual([]);
  });

  describe('when nothing has been seeded yet', () => {
    beforeEach(async () => {
      provideReviewUsers();
      useRoutes(freshSeedRoutes);
      await seed(['extra@discente.uefs.br']);
    });

    it('enrolls the review students plus the extra seeded emails in the room', () => {
      expect(queryParams(mockDataSource.query, 'email = ANY($4)')).toEqual([
        ['room-1', 'student-ana', 'student-joao', ['extra@discente.uefs.br']],
      ]);
    });

    it('creates the opening session with the review table', () => {
      expect(
        queryParams(mockDataSource.query, 'VALUES ($1, $7, $2, $3, $4, $5, $6)'),
      ).toContainEqual([
        'problem-1',
        'Sessão 1 - Abertura',
        'Sessão 1 - Abertura',
        '2026-10-01',
        1,
        'concluida',
        'table-1',
      ]);
    });

    it('records attendance for both review sessions', () => {
      expect(queryParams(mockDataSource.query, 'INSERT INTO attendances')).toEqual([
        ['sess-1', 'student-ana', 'student-joao', 'tutor-carlos'],
        ['sess-2', 'student-ana', 'student-joao', 'tutor-carlos'],
      ]);
    });

    it('grades every criterion of the review sessions', () => {
      expect(queryParams(mockDataSource.query, 'INSERT INTO criterion_grades')).toEqual([
        ['sess-1', 'student-ana', 'crit-1', 9],
        ['sess-1', 'student-joao', 'crit-1', 8.5],
        ['sess-1', 'student-ana', 'crit-2', 9],
        ['sess-1', 'student-joao', 'crit-2', 8.5],
        ['sess-2', 'student-ana', 'crit-1', 9.5],
        ['sess-2', 'student-ana', 'crit-2', 9.5],
      ]);
    });

    it('writes session scoped feedbacks for the opening session', () => {
      expect(queryParams(mockDataSource.query, "$4, 'SESSAO'")).toEqual([
        ['tutor-carlos', 'problem-1', 'student-ana', 'sess-1', 'student-joao'],
      ]);
    });

    it('writes a problem scoped feedback', () => {
      expect(queryParams(mockDataSource.query, "'PROBLEMA'")).toEqual([
        ['tutor-carlos', 'problem-1'],
      ]);
    });

    it('writes no student scoped feedback', () => {
      expect(queryParams(mockDataSource.query, "'ALUNO'")).toEqual([]);
    });
  });

  describe('when the review data was already seeded', () => {
    beforeEach(async () => {
      provideReviewUsers();
      useRoutes(alreadySeededRoutes);
      await seed();
    });

    it('reuses the existing review room', () => {
      expect(queryParams(mockDataSource.query, 'INSERT INTO rooms')).toEqual([]);
    });

    it('reuses the existing review sessions', () => {
      expect(queryParams(mockDataSource.query, 'INSERT INTO sessions')).toEqual([]);
    });
  });

  it.each<{ route: string; routes: SqlRoute[]; error: string }>([
    {
      route: 'the review table is unavailable',
      routes: [
        ['SELECT id FROM problems', rows({ id: 'problem-1' })],
        ['FROM performance_tables', rows()],
      ],
      error: 'A tabela Barema PBL não está disponível para a turma.',
    },
    {
      route: 'the review problem insert returns no id',
      routes: [
        ['SELECT id FROM problems', rows()],
        ['INSERT INTO problems', rows()],
      ],
      error: 'Falha ao criar o problema de revisão.',
    },
    {
      route: 'the review session insert returns no id',
      routes: [
        ['SELECT id FROM problems', rows({ id: 'problem-1' })],
        ['FROM performance_tables', rows({ id: 'table-1' })],
        ['SELECT id FROM sessions', rows()],
        ['INSERT INTO sessions', rows()],
      ],
      error: 'Falha ao criar uma sessão de revisão.',
    },
    {
      route: 'the default session formula insert returns no id',
      routes: [
        ['SELECT id FROM problems', rows({ id: 'problem-1' })],
        ['FROM performance_tables', rows({ id: 'table-1' })],
        ['SELECT id FROM sessions', rows()],
        ['INSERT INTO sessions', rows({ id: 'session-1' })],
        ['SELECT id FROM formulas', rows()],
        ['INSERT INTO formulas', rows()],
      ],
      error: 'Falha ao criar a fórmula padrão da sessão de revisão.',
    },
  ])('reports setup errors when $route', async ({ routes, error }) => {
    provideReviewUsers();
    useRoutes([...roomRoutes, ...routes]);

    await expect(seed()).rejects.toThrow(error);
  });
});
