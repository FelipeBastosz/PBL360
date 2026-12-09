import type { EntityManager } from 'typeorm';
import type { ReceivedGradeChange } from '../../domain/repositories/received-feedback.repository';

// Latest tutor change to each session grade of the student, across every source that feeds it:
// criterion edits after submission, self-assessment, peer form and Planning Poker adjustments, and
// a Planning Poker round decided with a tutor grade instead of the vote average (REAJUSTAR).
// A REAJUSTAR that keeps the average is not a change, so it is ignored.
export const READ_SESSION_GRADE_CHANGES = `
  SELECT DISTINCT ON (adj.session_id)
         adj.session_id AS "sessionId", adj.justification, adj.created_at AS "changedAt"
    FROM (
      SELECT e.session_id, ga.justification, ga.created_at, ga.id
        FROM grade_adjustments ga
        JOIN evaluation_items ei ON ei.id = ga.evaluation_item_id
        JOIN evaluations e ON e.id = ei.evaluation_id
       WHERE e.problem_id = $1 AND e.student_id = $2
         AND e.type = 'TUTOR_SESSION' AND e.status = 'SUBMITTED'
      UNION ALL
      SELECT e.session_id, ga.justification, ga.created_at, ga.id
        FROM grade_adjustments ga
        JOIN evaluations e ON e.id = ga.evaluation_id
       WHERE e.problem_id = $1 AND e.student_id = $2
      UNION ALL
      SELECT ga.session_id, ga.justification, ga.created_at, ga.id
        FROM grade_adjustments ga
        JOIN sessions s ON s.id = ga.session_id
       WHERE s.problem_id = $1 AND ga.student_id = $2
      UNION ALL
      SELECT ps.session_id, ga.justification, ga.created_at, ga.id
        FROM grade_adjustments ga
        JOIN poker_rounds pr ON pr.id = ga.poker_round_id
        JOIN poker_sessions ps ON ps.id = pr.poker_id
        JOIN sessions s ON s.id = ps.session_id
       WHERE s.problem_id = $1 AND pr.student_id = $2
      UNION ALL
      SELECT ps.session_id, pr.justification, pr.decided_at, pr.id
        FROM poker_rounds pr
        JOIN poker_sessions ps ON ps.id = pr.poker_id
        JOIN sessions s ON s.id = ps.session_id
       WHERE s.problem_id = $1 AND pr.student_id = $2
         AND pr.status = 'DECIDED' AND pr.adjusted
         AND pr.final_grade IS DISTINCT FROM pr.average
    ) adj
   ORDER BY adj.session_id, adj.created_at DESC, adj.id DESC;
`;

interface GradeChangeRow {
  sessionId: string;
  justification: string | null;
  changedAt: Date;
}

export async function readReceivedGradeChanges(
  manager: EntityManager,
  problemId: string,
  studentId: string,
): Promise<Map<string, ReceivedGradeChange>> {
  const rows = await manager.query<GradeChangeRow[]>(READ_SESSION_GRADE_CHANGES, [
    problemId,
    studentId,
  ]);
  return new Map(
    rows.map((row) => [
      row.sessionId,
      { justification: row.justification?.trim() || null, changedAt: row.changedAt },
    ]),
  );
}
