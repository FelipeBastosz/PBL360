import type { DataSource, EntityManager } from 'typeorm';
import { firstRowOrNull, requireFirstRow } from '@/shared/database/rows';
import type { Feedback } from '../../domain/entities/feedback.entity';
import { FeedbackScope } from '../../domain/enums/feedback-scope.enum';
import { toFeedbackEntity, type FeedbackRow } from './feedback-row.mapper';
import {
  FEEDBACK_COLUMNS,
  INSERT_FEEDBACK_QUERY,
  INSERT_FEEDBACK_REVISION_QUERY,
  toFeedbackParams,
  toRevisionParams,
  UPDATE_FEEDBACK_QUERY,
} from './feedback.queries';

const LOCK_GENERAL_QUERY = `
  SELECT ${FEEDBACK_COLUMNS}
  FROM feedback
  WHERE problema_id = $1 AND escopo = 'PROBLEMA'
  FOR UPDATE;
`;

const LOCK_SESSION_QUERY = `
  SELECT ${FEEDBACK_COLUMNS}
  FROM feedback
  WHERE sessao_id = $1 AND destinatario_id = $2 AND escopo = 'SESSAO'
  FOR UPDATE;
`;

const LOCK_STUDENT_QUERY = `
  SELECT ${FEEDBACK_COLUMNS}
  FROM feedback
  WHERE problema_id = $1
    AND destinatario_id = $2
    AND escopo = 'ALUNO'
    AND (($3::uuid IS NULL AND sessao_id IS NULL) OR sessao_id = $3::uuid)
  FOR UPDATE;
`;

function resolveLockQuery(feedback: Feedback): { sql: string; params: unknown[] } {
  if (feedback.scope === FeedbackScope.PROBLEM) {
    return { sql: LOCK_GENERAL_QUERY, params: [feedback.problemId] };
  }
  if (feedback.scope === FeedbackScope.SESSION) {
    return { sql: LOCK_SESSION_QUERY, params: [feedback.sessionId, feedback.recipientId] };
  }
  return {
    sql: LOCK_STUDENT_QUERY,
    params: [feedback.problemId, feedback.recipientId, feedback.sessionId ?? null],
  };
}

const toUpdateParams = (existing: Feedback): unknown[] => [
  existing.id,
  existing.authorId,
  existing.score,
  existing.text,
  existing.editedAt,
  existing.sessionId ?? null,
];

async function applyConcurrentUpdate(
  manager: EntityManager,
  existingRow: FeedbackRow,
  incoming: Feedback,
): Promise<Feedback> {
  const existing = toFeedbackEntity(existingRow);
  const revision = existing.update(
    incoming.score,
    incoming.text,
    incoming.authorId,
    incoming.justification,
  );
  await manager.query(INSERT_FEEDBACK_REVISION_QUERY, toRevisionParams(revision));
  await manager.query(UPDATE_FEEDBACK_QUERY, toUpdateParams(existing));
  return existing;
}

export async function resolveFeedbackInsertConflict(
  dataSource: DataSource,
  feedback: Feedback,
): Promise<Feedback> {
  return dataSource.transaction(async (manager) => {
    const { sql, params } = resolveLockQuery(feedback);
    const existingRows = await manager.query<FeedbackRow[]>(sql, params);
    const existingRow = firstRowOrNull(existingRows);
    if (existingRow) {
      return applyConcurrentUpdate(manager, existingRow, feedback);
    }
    const retryRows = await manager.query<FeedbackRow[]>(
      INSERT_FEEDBACK_QUERY,
      toFeedbackParams(feedback),
    );
    return toFeedbackEntity(requireFirstRow(retryRows, 'Failed to insert feedback.'));
  });
}
