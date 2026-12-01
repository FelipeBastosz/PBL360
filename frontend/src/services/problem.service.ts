import type {
  CreateProblemPayload,
  Problem,
  ProblemAttachment,
  ProblemDeletionImpact,
  ProblemDeliveries,
  ProblemDelivery,
  ProblemPerformanceTable,
  UpdateProblemPayload,
} from '@/types/problem';
import type { ExportProblemReportOptions } from '@/types/problemReport';
import { api } from './api';

const problemsOf = (roomId: string) => `/salas/${roomId}/problemas`;
const attachmentsOf = (roomId: string, problemId: string) =>
  `${problemsOf(roomId)}/${problemId}/anexos`;
const deliveriesOf = (roomId: string, problemId: string) =>
  `${problemsOf(roomId)}/${problemId}/entregas`;

export const problemService = {
  list: (roomId: string) => api.get<Problem[]>(problemsOf(roomId)).then((r) => r.data),

  getById: (roomId: string, problemId: string) =>
    api.get<Problem>(`${problemsOf(roomId)}/${problemId}`).then((r) => r.data),

  create: (roomId: string, payload: CreateProblemPayload) =>
    api.post<Problem>(problemsOf(roomId), payload).then((r) => r.data),

  update: (roomId: string, problemId: string, payload: UpdateProblemPayload) =>
    api.put<Problem>(`${problemsOf(roomId)}/${problemId}`, payload).then((r) => r.data),

  getDeletionImpact: (roomId: string, problemId: string) =>
    api
      .get<ProblemDeletionImpact>(`${problemsOf(roomId)}/${problemId}/impacto-exclusao`)
      .then((r) => r.data),

  // Only allowed while the problem has no sessions; the API answers 409 afterwards.
  changePerformanceTable: (roomId: string, problemId: string, tabelaId: string) =>
    api
      .put<ProblemPerformanceTable>(`${problemsOf(roomId)}/${problemId}/tabela-desempenho`, {
        tabelaId,
      })
      .then((r) => r.data),

  remove: (roomId: string, problemId: string) =>
    api.delete<void>(`${problemsOf(roomId)}/${problemId}`).then(() => undefined),

  exportReport: (
    roomId: string,
    problemId: string,
    formato: 'PDF' | 'XLSX',
    options?: ExportProblemReportOptions,
  ) =>
    api
      .get<Blob>(`/salas/${roomId}/problemas/${problemId}/relatorio/exportacao`, {
        params: {
          formato,
          ocultarNomes: options?.ocultarNomes,
          mostrarPendencias: options?.mostrarPendencias,
          mostrarMarcacoes: options?.mostrarMarcacoes,
          mostrarFeedback: options?.mostrarFeedback,
        },
        responseType: 'blob',
      })
      .then((r) => r.data),

  listAttachments: (roomId: string, problemId: string) =>
    api.get<ProblemAttachment[]>(attachmentsOf(roomId, problemId)).then((r) => r.data),

  uploadAttachment: (
    roomId: string,
    problemId: string,
    file: File,
    onProgress?: (percent: number) => void,
  ) => {
    const form = new FormData();
    form.append('arquivo', file);
    return api
      .post<ProblemAttachment>(attachmentsOf(roomId, problemId), form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (event) => {
          if (onProgress && event.total && event.total > 0) {
            onProgress(Math.min(100, Math.round((event.loaded * 100) / event.total)));
          }
        },
      })
      .then((r) => r.data);
  },

  downloadAttachment: (roomId: string, problemId: string, attachmentId: string) =>
    api
      .get<Blob>(`${attachmentsOf(roomId, problemId)}/${attachmentId}/arquivo`, {
        responseType: 'blob',
      })
      .then((r) => r.data),

  deleteAttachment: (roomId: string, problemId: string, attachmentId: string) =>
    api.delete<void>(`${attachmentsOf(roomId, problemId)}/${attachmentId}`).then(() => undefined),

  listDeliveries: (roomId: string, problemId: string) =>
    api.get<ProblemDeliveries>(deliveriesOf(roomId, problemId)).then((r) => r.data),

  // The API takes the author from the token and replaces only that student's previous link.
  registerDelivery: (roomId: string, problemId: string, url: string) =>
    api.post<ProblemDelivery>(deliveriesOf(roomId, problemId), { url }).then((r) => r.data),
};
