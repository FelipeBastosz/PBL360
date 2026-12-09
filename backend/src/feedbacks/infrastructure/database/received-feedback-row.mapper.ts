import type {
  ReceivedFeedback,
  ReceivedGradeChange,
  ReceivedProblemFeedbacks,
  ReceivedSessionComponents,
} from '../../domain/repositories/received-feedback.repository';
import type { ReceivedFeedbackGrades } from './received-feedback-grades.reads';

export interface ReceivedFeedbackRow {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: Date;
  editedAt: Date | null;
  scope: 'ALUNO' | 'PROBLEMA' | 'SESSAO';
  sessionId: string | null;
  problemId: string;
  roomId: string;
  score: string | number | null;
}

export interface ReceivedSessionRow {
  sessionId: string;
  label: string;
  date: string;
}

export interface SubmittedSessionEvaluationRow {
  sessionId: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
  problemId: string;
  roomId: string;
}

export function toReceivedFeedback(
  row: ReceivedFeedbackRow,
  newlyRead: Set<string>,
  score: number | null,
  components?: ReceivedSessionComponents,
): ReceivedFeedback {
  return {
    id: row.id,
    author: { id: row.authorId, name: row.authorName },
    text: row.text,
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    isNew: newlyRead.has(row.id),
    score,
    ...(components ? { components } : {}),
  };
}

export function toGradeOnlySessionFeedback(
  row: SubmittedSessionEvaluationRow,
  score: number,
  components?: ReceivedSessionComponents,
): ReceivedFeedback {
  return {
    id: null,
    author: { id: row.authorId, name: row.authorName },
    text: null,
    createdAt: row.createdAt,
    editedAt: null,
    isNew: false,
    score,
    ...(components ? { components } : {}),
  };
}

export function toReceivedProblem(
  rows: ReceivedFeedbackRow[],
  sessions: ReceivedSessionRow[],
  newlyRead: Set<string>,
  grades: ReceivedFeedbackGrades,
  evaluations: SubmittedSessionEvaluationRow[] = [],
  gradeChanges: Map<string, ReceivedGradeChange> = new Map(),
): ReceivedProblemFeedbacks {
  const general = rows.find((row) => row.scope === 'PROBLEMA');
  return {
    finalScore: grades.finalScore,
    general: general ? toReceivedFeedback(general, newlyRead, grades.finalScore) : null,
    sessions: sessions.map((session) =>
      toSessionFeedback(session, { rows, newlyRead, grades, evaluations, gradeChanges }),
    ),
  };
}

function resolveSessionFeedback(
  row: ReceivedFeedbackRow | undefined,
  evaluation: SubmittedSessionEvaluationRow | undefined,
  newlyRead: Set<string>,
  score: number | null,
  components?: ReceivedSessionComponents,
): ReceivedFeedback | null {
  if (row) return toReceivedFeedback(row, newlyRead, score, components);
  if (evaluation && score !== null)
    return toGradeOnlySessionFeedback(evaluation, score, components);
  return null;
}

interface SessionFeedbackContext {
  rows: ReceivedFeedbackRow[];
  newlyRead: Set<string>;
  grades: ReceivedFeedbackGrades;
  evaluations: SubmittedSessionEvaluationRow[];
  gradeChanges: Map<string, ReceivedGradeChange>;
}

function toSessionFeedback(
  session: ReceivedSessionRow,
  { rows, newlyRead, grades, evaluations, gradeChanges }: SessionFeedbackContext,
) {
  const row = rows.find((item) => item.scope === 'SESSAO' && item.sessionId === session.sessionId);
  const evaluation = evaluations.find((item) => item.sessionId === session.sessionId);
  const score = grades.sessions.get(session.sessionId) ?? null;
  const components = grades.components?.get(session.sessionId);
  return {
    ...session,
    feedback: resolveSessionFeedback(row, evaluation, newlyRead, score, components),
    gradeChange: visibleGradeChange(gradeChanges, session.sessionId, score),
    ...(components ? { score, components } : {}),
  };
}

// A change is shown only alongside a grade the student can already see.
export function visibleGradeChange(
  gradeChanges: Map<string, ReceivedGradeChange>,
  sessionId: string,
  score: number | null,
): ReceivedGradeChange | null {
  return score === null ? null : (gradeChanges.get(sessionId) ?? null);
}
