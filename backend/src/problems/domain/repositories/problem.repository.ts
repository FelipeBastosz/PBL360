import type { Problem } from '../entities/problem.entity';

export const PROBLEM_REPOSITORY = Symbol('PROBLEM_REPOSITORY');

export interface ProblemDeletionImpact {
  sessions: number;
  grades: number;
  feedbacks: number;
  evaluations: number;
  deliveries: number;
  problemAttachments: number;
}

export interface ProblemRepository {
  getDeletionImpact(problemId: string): Promise<ProblemDeletionImpact>;
  listSessions(problemId: string): Promise<Array<{ id: string; title: string }>>;
  updateDetails(input: UpdateProblemDetails): Promise<Problem>;
  create(problem: Problem): Promise<Problem>;
  findById(id: string): Promise<Problem | null>;
  findByRoomId(roomId: string): Promise<Problem[]>;
  hasSessions(problemId: string): Promise<boolean>;
  countSessions(problemId: string): Promise<number>;
  delete(id: string, roomId: string): Promise<void>;
}

export interface UpdateProblemDetails {
  id: string;
  roomId: string;
  authorId: string;
  title: string;
}
