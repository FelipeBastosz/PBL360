import { getMetadataArgsStorage } from 'typeorm';
import { User } from '@/users/domain/entities/user.entity';
import { Session } from './session.entity';
import { Attendance } from './attendance.entity';

describe('Attendance mapping', () => {
  it('maps each attendance relation to its target entity', () => {
    const targets = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === Attendance)
      .map((relation) => (relation.type as () => unknown)());

    expect(targets).toEqual([Session, User, User]);
  });
});
