import type { EvaluationStatus } from '@/evaluations/domain/enums/evaluation-status.enum';
import type { AttendanceStatus } from '../../domain/enums/attendance-status.enum';

export const SESSION_REPORT_REPOSITORY = Symbol('SESSION_REPORT_REPOSITORY');

export interface SessionReportStudentData {
  studentId: string;
  name: string;
  matricula: string | null;
  attendanceStatus: AttendanceStatus | string | null;
  tags: string[];
  evaluationStatus: EvaluationStatus | null;
  appliedBonus: number | null;
  feedback: { text: string; authorName: string } | null;
}

export interface SessionReportData {
  room: {
    id: string;
    name: string;
    courseCode: string;
    semester: string;
  };
  problem: {
    id: string;
    title: string;
    orderIndex: number | null;
  };
  session: {
    id: string;
    title: string;
    orderIndex: number | null;
    date: string | Date;
  };
  students: SessionReportStudentData[];
  generalFeedback: {
    text: string;
    authorName: string;
  } | null;
}

export interface SessionReportRepository {
  getSessionReportData(sessionId: string, roomId: string): Promise<SessionReportData>;
}
