import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { ProblemGradesResponse, StudentGradeRow } from '@/types/grades';
import type { ProblemFeedbacksResponse, StudentProblemFeedbackResponse } from '@/types/feedback';
import { useProblemGradesData } from './useProblemGradesData';
import type { EvaluationContext } from '../StudentGradeField';

function updateStudentFeedbacks(
  prev: ProblemFeedbacksResponse | null,
  saved: StudentProblemFeedbackResponse,
  fallbackName = '',
): ProblemFeedbacksResponse | null {
  if (!prev) return prev;
  const savedSessionId = saved.sessaoId ?? saved.sessionId;
  const matches = (item: (typeof prev.alunos)[number]) => {
    const itemSessionId = item.sessaoId ?? item.feedback?.sessaoId ?? item.feedback?.sessionId;
    const sameStudent = item.alunoId === saved.destinatarioId;
    return savedSessionId ? sameStudent && itemSessionId === savedSessionId : sameStudent;
  };
  const updatedAlunos = prev.alunos.map((item) =>
    matches(item) ? { ...item, feedback: saved, sessaoId: savedSessionId } : item,
  );
  if (!updatedAlunos.some(matches)) {
    updatedAlunos.push({
      alunoId: saved.destinatarioId,
      nome: fallbackName,
      sessaoId: savedSessionId,
      feedback: saved,
    });
  }
  return { ...prev, alunos: updatedAlunos };
}

function findStudentFeedback(
  feedbacks: ProblemFeedbacksResponse | null,
  studentId: string,
  sessionId?: string,
): StudentProblemFeedbackResponse | null {
  if (!feedbacks?.alunos) return null;
  if (sessionId) {
    const match = feedbacks.alunos.find(
      (a) =>
        a.alunoId === studentId &&
        (a.sessaoId === sessionId ||
          a.feedback?.sessaoId === sessionId ||
          a.feedback?.sessionId === sessionId),
    );
    return match?.feedback ?? null;
  }
  return feedbacks.alunos.find((a) => a.alunoId === studentId)?.feedback ?? null;
}

function updateStudentGradeOptimistic(
  prev: ProblemGradesResponse | null,
  studentId: string,
  sessionId?: string,
  newGrade?: number | null,
): ProblemGradesResponse | null {
  if (!prev || !sessionId || newGrade === undefined) return prev;
  const updatedAlunos = prev.alunos.map((aluno) => {
    if (aluno.alunoId !== studentId) return aluno;
    const updatedSessoes = aluno.sessoes.map((s) =>
      s.sessaoId === sessionId ? { ...s, nota: newGrade } : s,
    );
    return { ...aluno, sessoes: updatedSessoes };
  });
  return { ...prev, alunos: updatedAlunos };
}

function clearStudentFeedback(
  prev: ProblemFeedbacksResponse | null,
  studentId: string,
  sessionId?: string,
): ProblemFeedbacksResponse | null {
  if (!prev) return prev;
  const updatedAlunos = prev.alunos.map((item) => {
    const itemSessionId = item.sessaoId ?? item.feedback?.sessaoId ?? item.feedback?.sessionId;
    const sameStudent = item.alunoId === studentId;
    const isMatch = sessionId ? sameStudent && itemSessionId === sessionId : sameStudent;
    return isMatch ? { ...item, feedback: null } : item;
  });
  return { ...prev, alunos: updatedAlunos };
}

function applyFeedbackSaved(
  data: ReturnType<typeof useProblemGradesData>,
  saved: StudentProblemFeedbackResponse | null,
  studentId?: string,
  studentName?: string,
  sessionId?: string,
) {
  if (saved === null) {
    if (studentId) {
      data.setFeedbacks((prev) => clearStudentFeedback(prev, studentId, sessionId));
    }
    data.refetch();
    return;
  }
  data.setFeedbacks((prev) => updateStudentFeedbacks(prev, saved, studentName));
  if (sessionId) {
    data.setGrades((prev) =>
      updateStudentGradeOptimistic(prev, saved.destinatarioId, sessionId, saved.nota),
    );
  }
  data.refetch();
}

function resolveSelectedStudent(
  state: StudentGradeRow | null,
  evalCtx: EvaluationContext | null,
  grades: ProblemGradesResponse | null,
): StudentGradeRow | null {
  if (state) return state;
  if (!evalCtx || !grades) return null;
  return grades.alunos.find((a) => a.alunoId === evalCtx.studentId) ?? null;
}

export function useProblemGradesController() {
  const { roomId = '', problemId = '' } = useParams<{ roomId: string; problemId: string }>();
  const { user } = useAuth();
  const data = useProblemGradesData(roomId, problemId, user?.tipo === 'PROFESSOR');
  const [hideNames, setHideNames] = useState(false);
  const [selectedEvaluation, setSelectedEvaluation] = useState<EvaluationContext | null>(null);
  const [selectedStudentState, setSelectedStudentState] = useState<StudentGradeRow | null>(null);

  const selectedStudent = resolveSelectedStudent(
    selectedStudentState,
    selectedEvaluation,
    data.grades,
  );

  const handleClose = () => {
    setSelectedEvaluation(null);
    setSelectedStudentState(null);
  };

  const handleStudentFeedbackSaved = (saved: StudentProblemFeedbackResponse | null) => {
    applyFeedbackSaved(
      data,
      saved,
      selectedStudent?.alunoId ?? selectedEvaluation?.studentId,
      selectedStudent?.nome,
      selectedEvaluation?.sessionId,
    );
  };

  const currentStudentFeedback =
    selectedEvaluation?.existingFeedback !== undefined
      ? selectedEvaluation.existingFeedback
      : selectedStudent
        ? findStudentFeedback(
            data.feedbacks,
            selectedStudent.alunoId,
            selectedEvaluation?.sessionId,
          )
        : null;

  return {
    roomId,
    problemId,
    ...data,
    hideNames,
    setHideNames,
    selectedEvaluation,
    setSelectedEvaluation,
    selectedStudent,
    setSelectedStudent: setSelectedStudentState,
    handleClose,
    currentStudentFeedback,
    handleStudentFeedbackSaved,
  };
}
