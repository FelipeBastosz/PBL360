import { getMetadataArgsStorage } from 'typeorm';
import { User } from '@/users/domain/entities/user.entity';
import { Session } from './session.entity';
import { SessionRoleAssignment } from './session-role.entity';

describe('SessionRoleAssignment mapping', () => {
  it('maps each role assignment relation to its target entity', () => {
    const targets = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === SessionRoleAssignment)
      .map((relation) => (relation.type as () => unknown)());

    expect(targets).toEqual([Session, User]);
  });
});
