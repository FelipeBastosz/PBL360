import { IsNull, Not, QueryFailedError, type Repository } from 'typeorm';
import { ConflictError } from '@/shared/errors/application.error';
import { BehaviorTag } from '../../domain/entities/behavior-tag.entity';
import { PgBehaviorTagRepository } from './pg-behavior-tag.repository';

const queryError = (driverError: { code?: string; constraint?: string }): QueryFailedError =>
  new QueryFailedError(
    'INSERT INTO behavior_tags ...',
    [],
    Object.assign(new Error('db'), driverError),
  );

describe('PgBehaviorTagRepository', () => {
  const setup = () => {
    const repository = {
      find: jest.fn(),
      findOneBy: jest.fn(),
      existsBy: jest.fn(),
      save: jest.fn(),
    };
    return {
      repository,
      subject: new PgBehaviorTagRepository(repository as unknown as Repository<BehaviorTag>),
    };
  };

  it('lists active predefined and tutor owned tags ordered by name', async () => {
    const { repository, subject } = setup();
    const rows = [BehaviorTag.create({ tutorId: 't1', name: 'Participação' })];
    repository.find.mockResolvedValue(rows);
    await expect(subject.findAvailableForTutor('t1')).resolves.toBe(rows);
    expect(repository.find).toHaveBeenCalledWith({
      where: [
        { tutorId: IsNull(), active: true },
        { tutorId: 't1', active: true },
      ],
      order: { name: 'ASC' },
    });
  });

  it('checks only active tags for name ownership with and without an excluded id', async () => {
    const { repository, subject } = setup();
    const tag = BehaviorTag.create({ tutorId: 't1', name: 'Comunicação' });
    repository.findOneBy.mockResolvedValue(tag);
    await expect(subject.findById('tag1')).resolves.toBe(tag);
    expect(repository.findOneBy).toHaveBeenCalledWith({ id: 'tag1' });
    repository.existsBy.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(subject.existsForTutorWithName('t1', 'X')).resolves.toBe(false);
    expect(repository.existsBy).toHaveBeenLastCalledWith({
      tutorId: 't1',
      name: 'X',
      active: true,
    });
    await expect(subject.existsForTutorWithName('t1', 'X', 'tag1')).resolves.toBe(true);
    expect(repository.existsBy).toHaveBeenLastCalledWith({
      tutorId: 't1',
      name: 'X',
      active: true,
      id: Not('tag1'),
    });
    repository.save.mockResolvedValue(tag);
    await expect(subject.save(tag)).resolves.toBe(tag);
  });

  it('translates active tag unique violations (23505) into ConflictError', async () => {
    const { repository, subject } = setup();
    const tag = BehaviorTag.create({ tutorId: 't1', name: 'Comunicação' });
    repository.save.mockRejectedValueOnce(
      queryError({ code: '23505', constraint: 'uq_behavior_tags_tutor_name_active' }),
    );

    await expect(subject.save(tag)).rejects.toThrow(
      new ConflictError('Você já tem uma marcação com esse nome.'),
    );
  });

  it('rethrows unrelated database errors on save', async () => {
    const { repository, subject } = setup();
    const tag = BehaviorTag.create({ tutorId: 't1', name: 'Comunicação' });
    const otherError = queryError({ code: '23503', constraint: 'fk_behavior_tags_tutor' });
    repository.save.mockRejectedValueOnce(otherError);

    await expect(subject.save(tag)).rejects.toBe(otherError);
  });
});
