import type { GradesResponseDto } from '../../dtos/grades-response.dto';
import {
  filterByStudentAndSession,
  processStudentSession,
  processStudentSessionForGrade,
  resolveSessionModality,
  type StudentGradeContext,
} from './get-problem-grades.helper';
import type { SessionProcessingContext } from './session-grade-processing.helper';
import { collectSessionGrades } from './session-report-grade.helper';

const pendingSessionResult = {
  row: {
    session_id: 's-1',
    student_id: 'st-1',
    grade: null,
    situation: 'PENDENTE',
    formula_version: 1,
  },
  responseSession: {
    sessaoId: 's-1',
    nota: null,
    situacao: 'PENDENTE',
    modalidade: 'TUTOR',
  },
};

describe('grades helpers edge cases', () => {
  describe('filterByStudentAndSession', () => {
    const rows = [
      { session_id: 's-1', student_id: 'st-1', value: 1 },
      { session_id: 's-1', student_id: 'st-2', value: 2 },
    ];

    it('finds the row of the given student in the given session', () => {
      expect(filterByStudentAndSession(rows, 's-1', 'st-2')).toEqual({
        session_id: 's-1',
        student_id: 'st-2',
        value: 2,
      });
    });

    it('returns undefined when no row matches the session', () => {
      expect(filterByStudentAndSession(rows, 's-2', 'st-1')).toBeUndefined();
    });
  });

  it('falls back to TUTOR modality when no evaluation modality is active', () => {
    expect(
      resolveSessionModality(false, { self_eval_released: false, peer_eval_released: false }),
    ).toEqual({
      modality: 'TUTOR',
      modalityScore: null,
    });
  });

  it('exports processStudentSession for direct use', () => {
    const ctx: SessionProcessingContext = {
      session: { id: 's-1' },
      student: { id: 'st-1' },
      criteria: [],
      scores: [],
      attendances: [],
      roles: [],
      sessionComponents: [
        { type: 'CRITERIOS', weight: 70 },
        { type: 'PAPEL', weight: 30 },
      ],
      formulaVersion: 1,
      defaultSessionFormula: true,
    };

    expect(processStudentSession(ctx)).toEqual(pendingSessionResult);
  });

  it('exports processStudentSessionForGrade for direct use', () => {
    const gradeContext: StudentGradeContext = {
      student: { id: 'st-1' },
      sessions: [],
      criteria: [],
      scores: [],
      attendances: [],
      roles: [],
      sessionFormulas: [],
      problemComponents: [],
      problemFormulaVersion: 1,
      selfScores: [],
      peerScores: [],
      pokerScores: [],
      now: new Date('2026-10-12T12:00:00.000Z'),
    };

    expect(processStudentSessionForGrade(gradeContext, { id: 's-1' })).toEqual(
      pendingSessionResult,
    );
  });

  it('skips students without a matching session in collectSessionGrades', () => {
    const response: GradesResponseDto = {
      sessoes: [],
      alunos: [
        {
          alunoId: 'st-1',
          nome: 'Ana',
          matricula: '1',
          notaFinal: null,
          sessoes: [],
          autoavaliacao: { nota: null, situacao: 'PENDENTE' },
          pares: { nota: null, situacao: 'PENDENTE' },
        },
      ],
      mediaTurma: null,
      versoesFormula: { sessao: null, problema: null },
    };

    const grades = collectSessionGrades({ response, sessionGrades: [] }, 's-1');

    expect(grades.size).toBe(0);
  });
});
