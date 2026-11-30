import { api } from './api';
import type {
  ProblemFeedbacksResponse,
  StudentProblemFeedbackResponse,
  GeneralFeedbackResponse,
  SaveStudentFeedbackPayload,
  SaveGeneralFeedbackPayload,
  ReceivedFeedbackResponse,
  ReceivedProblemFeedbacksResponse,
  FeedbackTemplateResponse,
} from '@/types/feedback';

export const feedbackService = {
  listTemplates: (): Promise<FeedbackTemplateResponse[]> =>
    api.get<FeedbackTemplateResponse[]>('/modelos-feedback').then((r) => r.data),

  getProblemFeedbacks: (roomId: string, problemId: string): Promise<ProblemFeedbacksResponse> =>
    api
      .get<ProblemFeedbacksResponse>(`/salas/${roomId}/problemas/${problemId}/feedbacks`)
      .then((r) => r.data),

  saveStudentFeedback: (
    roomId: string,
    problemId: string,
    alunoId: string,
    payload: SaveStudentFeedbackPayload,
  ): Promise<StudentProblemFeedbackResponse | null> =>
    api
      .put<StudentProblemFeedbackResponse | null>(
        `/salas/${roomId}/problemas/${problemId}/feedbacks/alunos/${alunoId}`,
        payload,
      )
      .then((r) => r.data ?? null),

  saveGeneralFeedback: (
    roomId: string,
    problemId: string,
    payload: SaveGeneralFeedbackPayload,
  ): Promise<GeneralFeedbackResponse | null> =>
    api
      .put<GeneralFeedbackResponse | null>(
        `/salas/${roomId}/problemas/${problemId}/feedbacks/geral`,
        payload,
      )
      .then((r) => r.data ?? null),

  getMySessionFeedback: (sessionId: string): Promise<ReceivedFeedbackResponse | null> =>
    api
      .get<ReceivedFeedbackResponse | null>(`/sessoes/${sessionId}/meu-feedback`)
      .then((r) => r.data),

  getMyProblemFeedbacks: (
    roomId: string,
    problemId: string,
  ): Promise<ReceivedProblemFeedbacksResponse> =>
    api
      .get<ReceivedProblemFeedbacksResponse>(
        `/salas/${roomId}/problemas/${problemId}/meus-feedbacks`,
      )
      .then((r) => r.data),
};
