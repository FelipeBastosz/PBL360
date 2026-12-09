import type { RelationMetadataArgs } from 'typeorm/metadata-args/RelationMetadataArgs';

export const resolveRelationType = ({ type }: Pick<RelationMetadataArgs, 'type'>): unknown =>
  typeof type === 'function' ? (type as () => unknown)() : type;
