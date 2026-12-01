import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { violatedUniqueConstraint } from '@/shared/database/unique-violation';
import { ConflictError } from '@/shared/errors/application.error';
import { BehaviorTag } from '../../domain/entities/behavior-tag.entity';
import type { BehaviorTagRepository } from '../../domain/repositories/behavior-tag.repository';

const ACTIVE_TUTOR_TAG_NAME_INDEX = 'uq_behavior_tags_tutor_name_active';

@Injectable()
export class PgBehaviorTagRepository implements BehaviorTagRepository {
  constructor(
    @InjectRepository(BehaviorTag)
    private readonly tags: Repository<BehaviorTag>,
  ) {}

  findAvailableForTutor(tutorId: string): Promise<BehaviorTag[]> {
    return this.tags.find({
      where: [
        { tutorId: IsNull(), active: true },
        { tutorId, active: true },
      ],
      order: { name: 'ASC' },
    });
  }

  findById(id: string): Promise<BehaviorTag | null> {
    return this.tags.findOneBy({ id });
  }

  existsForTutorWithName(tutorId: string, name: string, ignoreId?: string): Promise<boolean> {
    return this.tags.existsBy({
      tutorId,
      name,
      active: true,
      ...(ignoreId ? { id: Not(ignoreId) } : {}),
    });
  }

  async save(tag: BehaviorTag): Promise<BehaviorTag> {
    try {
      return await this.tags.save(tag);
    } catch (error) {
      if (violatedUniqueConstraint(error) === ACTIVE_TUTOR_TAG_NAME_INDEX) {
        throw new ConflictError('Você já tem uma marcação com esse nome.');
      }

      throw error;
    }
  }
}
