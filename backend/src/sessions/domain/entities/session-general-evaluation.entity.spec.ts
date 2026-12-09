import { getMetadataArgsStorage } from 'typeorm';
import { User } from '@/users/domain/entities/user.entity';
import { Session } from './session.entity';
import { SessionGeneralEvaluation } from './session-general-evaluation.entity';

describe('SessionGeneralEvaluation mapping', () => {
  it('maps each general evaluation relation to its target entity', () => {
    const targets = getMetadataArgsStorage()
      .relations.filter((relation) => relation.target === SessionGeneralEvaluation)
      .map((relation) => (relation.type as () => unknown)());

    expect(targets).toEqual([Session, User, User]);
  });
});
