import { FeedbackScope } from '@/feedbacks/domain/enums/feedback-scope.enum';
import type { ProblemFeedbackDetail } from '@/feedbacks/domain/repositories/feedback.repository';
import type { Problem } from '@/problems/domain/entities/problem.entity';
import { ReportFileFormat } from '@/report-files/domain/report-document';
import type { Room } from '@/rooms/domain/entities/room.entity';
import type { GradesResponseDto } from '../application/dtos/grades-response.dto';
import {
  buildProblemReportDocument,
  type BuildProblemReportParams,
} from '../application/use-cases/helpers/problem-report-document.helper';
import type { ProblemObservationTagDetail } from '../domain/repositories/grades.repository';

export const reportRoom = {
  id: 'room-1',
  name: 'Turma A — Medicina',
  courseCode: 'MED101',
  semester: '2026.2',
} as Room;

export const reportProblem = {
  id: 'problem-1',
  roomId: 'room-1',
  title: 'Problema 1 — Dor torácica',
  orderIndex: 1,
} as Problem;

export const reportProblemWithoutOrder = {
  id: 'problem-1',
  roomId: 'room-1',
  title: 'Problema 1 — Dor torácica',
  orderIndex: undefined,
} as Problem;

export const reportGrades: GradesResponseDto = {
  sessoes: [
    { id: 'sess-1', rotulo: 'Abertura', data: '2026-10-01' },
    { id: 'sess-2', rotulo: 'Fechamento', data: '2026-10-08' },
  ],
  alunos: [
    {
      alunoId: 'aluno-1',
      nome: 'Ana Souza',
      matricula: '20260001',
      sessoes: [
        {
          sessaoId: 'sess-1',
          nota: 8.5,
          situacao: 'AVALIADA',
          modalidade: 'TUTOR',
          autoavaliacao: { nota: 8.5, situacao: 'AVALIADA' },
          pares: { nota: 8.5, situacao: 'AVALIADA' },
        },
        {
          sessaoId: 'sess-2',
          nota: 9.0,
          situacao: 'AVALIADA',
          modalidade: 'TUTOR',
          autoavaliacao: { nota: 9.0, situacao: 'AVALIADA' },
          pares: { nota: 9.0, situacao: 'AVALIADA' },
        },
      ],
      notaFinal: 8.75,
      autoavaliacao: { nota: 8.75, situacao: 'AVALIADA' },
      pares: { nota: 8.75, situacao: 'AVALIADA' },
    },
    {
      alunoId: 'aluno-2',
      nome: 'Bruno Lima',
      matricula: null,
      sessoes: [
        {
          sessaoId: 'sess-1',
          nota: 7.0,
          situacao: 'AVALIADA',
          modalidade: 'TUTOR',
          autoavaliacao: { nota: 7.0, situacao: 'AVALIADA' },
          pares: { nota: 7.0, situacao: 'AVALIADA' },
        },
        {
          sessaoId: 'sess-2',
          nota: null,
          situacao: 'PENDENTE',
          modalidade: 'TUTOR',
          autoavaliacao: { nota: null, situacao: 'PENDENTE' },
          pares: { nota: null, situacao: 'PENDENTE' },
        },
      ],
      notaFinal: null,
      autoavaliacao: { nota: null, situacao: 'PENDENTE' },
      pares: { nota: null, situacao: 'PENDENTE' },
    },
  ],
  mediaTurma: 8.75,
  versoesFormula: { sessao: 1, problema: 1 },
};

export const reportFeedbacks: ProblemFeedbackDetail[] = [
  {
    id: 'fb-1',
    scope: FeedbackScope.PROBLEM,
    authorId: 'tutor-1',
    authorName: 'Prof. Carlos',
    recipientId: null,
    recipientName: null,
    sessionId: null,
    sessionTitle: null,
    score: null,
    text: 'A turma evoluiu muito bem.',
    createdAt: new Date(),
    editedAt: null,
  },
  {
    id: 'fb-2',
    scope: FeedbackScope.SESSION,
    authorId: 'tutor-1',
    authorName: 'Prof. Carlos',
    recipientId: 'aluno-1',
    recipientName: 'Ana Souza',
    sessionId: 'sess-1',
    sessionTitle: 'Abertura',
    score: null,
    text: 'Excelente participação na abertura.',
    createdAt: new Date(),
    editedAt: null,
  },
  {
    id: 'fb-3',
    scope: FeedbackScope.STUDENT,
    authorId: 'tutor-2',
    authorName: 'Profa. Maria',
    recipientId: 'aluno-1',
    recipientName: 'Ana Souza',
    sessionId: null,
    sessionTitle: null,
    score: 9.0,
    text: 'Desempenho consistente em todo o problema.',
    createdAt: new Date(),
    editedAt: null,
  },
];

export const reportMarcacoes: ProblemObservationTagDetail[] = [
  {
    studentId: 'aluno-1',
    sessionId: 'sess-1',
    sessionTitle: 'Abertura',
    sessionOrderIndex: 1,
    tags: ['Participativo', 'Pontual'],
  },
  {
    studentId: 'aluno-2',
    sessionId: 'sess-1',
    sessionTitle: 'Abertura',
    sessionOrderIndex: 1,
    tags: ['Disperso'],
  },
];

export const justifiedReportGrades: GradesResponseDto = {
  ...reportGrades,
  alunos: [
    {
      alunoId: 'aluno-1',
      nome: 'Ana Souza',
      matricula: '20260001',
      sessoes: [
        {
          sessaoId: 'sess-1',
          nota: 8.5,
          situacao: 'AVALIADA',
          modalidade: 'TUTOR',
          autoavaliacao: { nota: 8.5, situacao: 'AVALIADA' },
          pares: { nota: 8.5, situacao: 'AVALIADA' },
        },
        {
          sessaoId: 'sess-2',
          nota: null,
          situacao: 'JUSTIFICADA',
          modalidade: 'TUTOR',
          autoavaliacao: { nota: null, situacao: 'JUSTIFICADA' },
          pares: { nota: null, situacao: 'JUSTIFICADA' },
        },
      ],
      notaFinal: 8.5,
      autoavaliacao: { nota: 8.5, situacao: 'AVALIADA' },
      pares: { nota: 8.5, situacao: 'AVALIADA' },
    },
  ],
};

export const buildProblemReport = (overrides: Partial<BuildProblemReportParams> = {}) =>
  buildProblemReportDocument({
    room: reportRoom,
    problem: reportProblem,
    grades: reportGrades,
    feedbacks: reportFeedbacks,
    format: ReportFileFormat.PDF,
    ...overrides,
  });
