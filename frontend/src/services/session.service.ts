import type {
  AssignSessionRolePayload,
  AssignedSessionRole,
  AttendanceRecordPayload,
  CreateSessionPayload,
  MemberSession,
  ProblemTableReport,
  RoomSession,
  SessionAttachment,
  SessionAttachmentCategory,
  RollCall,
  Session,
  SessionDeletionImpact,
  SessionRoleAssignment,
  UpdateSessionPayload,
  SessionReleasesResponse,
  UpdateReleasesPayload,
  ApplySessionTablePayload,
  SessionTableUpdateResult,
  SessionEvaluationConfig,
  UpdateSessionFormulaPayload,
  SessionFormulaConfig,
  SessionTableEditPermissions,
  EditSessionTablePayload,
  EditSessionTableResponse,
  SessionGeneralEvaluation,
  SaveSessionGeneralEvaluationPayload,
} from '@/types/session';
import type { ExportSessionReportOptions } from '@/types/sessionReport';
import { api } from './api';

const BASE = '/sessoes';

const sessionsOf = (roomId: string, problemId: string) =>
  `/salas/${roomId}/problemas/${problemId}/sessoes`;

export const sessionService = {
  list: (roomId: string, problemId: string) =>
    api.get<Session[]>(sessionsOf(roomId, problemId)).then((r) => r.data),

  getById: (roomId: string, problemId: string, sessionId: string) =>
    api.get<Session>(`${sessionsOf(roomId, problemId)}/${sessionId}`).then((r) => r.data),

  create: (roomId: string, problemId: string, payload: CreateSessionPayload) =>
    api.post<Session>(sessionsOf(roomId, problemId), payload).then((r) => r.data),

  update: (roomId: string, problemId: string, sessionId: string, payload: UpdateSessionPayload) =>
    api.put<Session>(`${sessionsOf(roomId, problemId)}/${sessionId}`, payload).then((r) => r.data),

  getDeletionImpact: (roomId: string, problemId: string, sessionId: string) =>
    api
      .get<SessionDeletionImpact>(`${sessionsOf(roomId, problemId)}/${sessionId}/impacto-exclusao`)
      .then((r) => r.data),

  remove: (roomId: string, problemId: string, sessionId: string) =>
    api.delete<void>(`${sessionsOf(roomId, problemId)}/${sessionId}`).then(() => undefined),

  getRollCall: (sessionId: string) =>
    api.get<RollCall>(`${BASE}/${sessionId}/chamada`).then((r) => r.data),

  saveRollCall: (sessionId: string, registros: AttendanceRecordPayload[]) =>
    api.put<RollCall>(`${BASE}/${sessionId}/chamada`, { registros }).then((r) => r.data),

  listRoles: (sessionId: string) =>
    api.get<SessionRoleAssignment[]>(`${BASE}/${sessionId}/papeis`).then((r) => r.data),

  assignRole: (sessionId: string, studentId: string, payload: AssignSessionRolePayload) =>
    api
      .put<AssignedSessionRole>(`${BASE}/${sessionId}/papeis/${studentId}`, payload)
      .then((r) => r.data),

  getForMember: (sessionId: string) =>
    api.get<MemberSession>(`${BASE}/${sessionId}`).then((r) => r.data),

  listForRoom: (roomId: string) =>
    api.get<RoomSession[]>(`/salas/${roomId}/sessoes`).then((r) => r.data),

  listAttachments: (sessionId: string) =>
    api.get<SessionAttachment[]>(`${BASE}/${sessionId}/anexos`).then((r) => r.data),

  listProblemTableReports: (roomId: string, problemId: string) =>
    api
      .get<ProblemTableReport[]>(`/salas/${roomId}/problemas/${problemId}/relatorios-mesa`)
      .then((r) => r.data),

  uploadAttachment: (
    sessionId: string,
    file: File,
    categoria: SessionAttachmentCategory = 'ANEXO_SESSAO',
  ) => {
    const form = new FormData();
    form.append('arquivo', file);
    form.append('categoria', categoria);
    return api
      .post<SessionAttachment>(`${BASE}/${sessionId}/anexos`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  downloadAttachment: (sessionId: string, attachmentId: string) =>
    api
      .get<Blob>(`${BASE}/${sessionId}/anexos/${attachmentId}`, { responseType: 'blob' })
      .then((r) => r.data),

  exportSessionReport: (
    sessaoId: string,
    formato: 'PDF' | 'XLSX',
    options?: ExportSessionReportOptions,
  ) =>
    api
      .get<Blob>(`${BASE}/${sessaoId}/relatorio/exportacao`, {
        params: {
          formato,
          ocultarNome: options?.ocultarNome,
          mostrarFeedBack: options?.mostrarFeedBack,
          mostrarMarcacoes: options?.mostrarMarcacoes,
        },
        responseType: 'blob',
      })
      .then((r) => r.data),

  deleteAttachment: (sessionId: string, attachmentId: string) =>
    api.delete<void>(`${BASE}/${sessionId}/anexos/${attachmentId}`).then(() => undefined),

  getReleases: (sessionId: string) =>
    api.get<SessionReleasesResponse>(`/sessoes/${sessionId}/liberacoes`).then((r) => r.data),

  updateReleases: (sessionId: string, payload: UpdateReleasesPayload) =>
    api
      .put<SessionReleasesResponse>(`/sessoes/${sessionId}/liberacoes`, payload)
      .then((r) => r.data),

  getEvaluationConfig: (sessionId: string) =>
    api
      .get<SessionEvaluationConfig>(`${BASE}/${sessionId}/configuracao-avaliacao`)
      .then((r) => r.data),

  applyTable: (sessionId: string, payload: ApplySessionTablePayload) =>
    api.put<SessionTableUpdateResult>(`${BASE}/${sessionId}/tabela`, payload).then((r) => r.data),

  updateFormula: (sessionId: string, payload: UpdateSessionFormulaPayload) =>
    api.put<SessionFormulaConfig>(`${BASE}/${sessionId}/formula`, payload).then((r) => r.data),

  restoreDefaultFormula: (sessionId: string) =>
    api
      .post<SessionFormulaConfig>(`${BASE}/${sessionId}/formula/restaurar-padrao`)
      .then((r) => r.data),

  getTableEditPermissions: (sessionId: string) =>
    api
      .get<SessionTableEditPermissions>(`${BASE}/${sessionId}/tabela/permissoes-edicao`)
      .then((r) => r.data),

  editSessionTable: (sessionId: string, payload: EditSessionTablePayload) =>
    api
      .put<EditSessionTableResponse>(`${BASE}/${sessionId}/tabela/edicao`, payload)
      .then((r) => r.data),

  getGeneralEvaluations: (sessionId: string) =>
    api
      .get<SessionGeneralEvaluation[] | SessionGeneralEvaluation | null>(
        `${BASE}/${sessionId}/avaliacao-geral`,
      )
      .then((r) => {
        if (Array.isArray(r.data)) return r.data;
        if (r.data) return [r.data];
        return [];
      }),

  saveGeneralEvaluation: (sessionId: string, payload: SaveSessionGeneralEvaluationPayload) =>
    api
      .put<SessionGeneralEvaluation | null>(`${BASE}/${sessionId}/avaliacao-geral`, payload)
      .then((r) => r.data ?? null),
};
