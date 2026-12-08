import { EvaluationStatus } from '@/evaluations/domain/enums/evaluation-status.enum';
import {
  ReportColumnType,
  ReportFileFormat,
  type ReportDocument,
  type ReportFile,
  type ReportTableSection,
  type ReportTextSection,
} from '@/report-files/domain/report-document';
import type { ReportFileGenerator } from '@/report-files/domain/services/report-file-generator';
import { ReportGenerationError } from '@/report-files/application/errors/report-generation.error';
import { ForbiddenError, NotFoundError } from '@/shared/errors/application.error';
import type { SessionAccessService } from '@/sessions/application/services/session-access.service';
import type {
  SessionReportData,
  SessionReportStudentData,
} from '@/sessions/domain/repositories/session-report.repository';
import type { GradesResponseDto } from '../dtos/grades-response.dto';
import type { ProblemGradesWithSessionGrades } from './helpers/get-problem-grades.helper';
import type { GetProblemGradesUseCase } from './get-problem-grades.use-case';
import { ExportSessionReportUseCase } from './export-session-report.use-case';

type SessionGrade = GradesResponseDto['alunos'][number]['sessoes'][number];

const notEvaluated = { nota: null, situacao: 'NAO_LIBERADA' };

const sessionGrade = (overrides: Partial<SessionGrade>): SessionGrade => ({
  sessaoId: 'sess-1',
  nota: null,
  situacao: 'PENDENTE',
  modalidade: 'TUTOR',
  autoavaliacao: notEvaluated,
  pares: { ...notEvaluated, origem: 'FORMULARIO' },
  ...overrides,
});

const gradesFor = (
  sessions: Record<string, SessionGrade>,
  exactGrades: Record<string, number | undefined> = {},
): ProblemGradesWithSessionGrades => ({
  response: {
    sessoes: [],
    alunos: Object.entries(sessions).map(([alunoId, session]) => ({
      alunoId,
      nome: alunoId,
      matricula: null,
      sessoes: [sessionGrade({ sessaoId: 'other-session', nota: 1 }), session],
      notaFinal: null,
      autoavaliacao: notEvaluated,
      pares: notEvaluated,
    })),
    mediaTurma: null,
    versoesFormula: { sessao: null, problema: null },
  },
  sessionGrades: Object.entries(sessions).flatMap(([alunoId, session]) => [
    { session_id: 'other-session', student_id: alunoId, grade: 1 },
    {
      session_id: session.sessaoId,
      student_id: alunoId,
      grade: exactGrades[alunoId] ?? session.nota,
    },
  ]),
});

const student = (overrides: Partial<SessionReportStudentData>): SessionReportStudentData => ({
  studentId: 'stud-1',
  name: 'Ana Souza',
  matricula: '2026001',
  attendanceStatus: 'PRESENT',
  role: null,
  roleScore: null,
  tags: [],
  evaluationStatus: null,
  appliedBonus: null,
  feedback: null,
  ...overrides,
});

const baseSessionReportData: SessionReportData = {
  room: {
    id: 'room-1',
    name: 'Turma A — Medicina 2026.2',
    courseCode: 'MED01',
    semester: '2026.2',
  },
  problem: { id: 'prob-1', title: 'Dor torácica aguda', orderIndex: 1 },
  session: { id: 'sess-1', title: 'Abertura', orderIndex: 1, date: '2026-10-14T10:00:00.000Z' },
  students: [
    student({
      role: 'COORDINATOR',
      roleScore: 9.0,
      tags: ['Participativa', 'Pontual'],
      evaluationStatus: EvaluationStatus.SUBMITTED,
      appliedBonus: 9.0,
      feedback: { text: 'Ótima condução da discussão.', authorName: 'Prof. Carlos' },
    }),
    student({
      studentId: 'stud-2',
      name: 'Bruno Lima',
      matricula: '2026002',
      attendanceStatus: 'LATE',
      role: 'TABLE_SECRETARY',
      roleScore: 8.0,
      tags: ['Atraso leve'],
      evaluationStatus: EvaluationStatus.DRAFT,
    }),
    student({
      studentId: 'stud-3',
      name: 'Carlos Dias',
      matricula: null,
      attendanceStatus: null,
    }),
  ],
  generalFeedback: {
    text: 'Sessão muito produtiva com participação ativa de todos.',
    authorName: 'Prof. Carlos',
  },
};

const baseGrades = gradesFor(
  {
    'stud-1': sessionGrade({ nota: 8.7, situacao: 'AVALIADA' }),
    'stud-2': sessionGrade({}),
    'stud-3': sessionGrade({}),
  },
  { 'stud-1': 8.7166 },
);

const sampleReportFile: ReportFile = {
  content: Buffer.from('%PDF-1.7...'),
  fileName: 'relatorio-sessao-1.pdf',
  contentType: 'application/pdf',
};

describe('ExportSessionReportUseCase', () => {
  let useCase: ExportSessionReportUseCase;
  let sessionAccess: jest.Mocked<SessionAccessService>;
  let reportRepository: { getSessionReportData: jest.Mock };
  let reportGenerator: jest.Mocked<ReportFileGenerator>;
  let getProblemGrades: { executeWithSessionGrades: jest.Mock };

  const exportReport = (overrides: Partial<Parameters<typeof useCase.execute>[0]> = {}) =>
    useCase.execute({
      sessionId: 'sess-1',
      format: ReportFileFormat.PDF,
      tutorId: 'tutor-1',
      ...overrides,
    });

  const generatedDocument = (): ReportDocument => reportGenerator.generate.mock.calls[0]![0];

  const tableRows = () => (generatedDocument().sections[0] as ReportTableSection).rows;

  beforeEach(() => {
    sessionAccess = {
      assertTutorCanAccessSessionById: jest.fn().mockResolvedValue({
        session: { id: 'sess-1', problemId: 'prob-1' },
        roomId: 'room-1',
      }),
    } as unknown as jest.Mocked<SessionAccessService>;
    reportRepository = { getSessionReportData: jest.fn().mockResolvedValue(baseSessionReportData) };
    reportGenerator = { generate: jest.fn().mockResolvedValue(sampleReportFile) };
    getProblemGrades = { executeWithSessionGrades: jest.fn().mockResolvedValue(baseGrades) };

    useCase = new ExportSessionReportUseCase(
      sessionAccess,
      reportRepository,
      reportGenerator,
      getProblemGrades as unknown as GetProblemGradesUseCase,
    );
  });

  describe('complete export', () => {
    it('authorizes the tutor for the requested session', async () => {
      await exportReport();

      expect(sessionAccess.assertTutorCanAccessSessionById.mock.calls).toEqual([
        ['sess-1', 'tutor-1'],
      ]);
    });

    it('loads the report data from the room of the authorized session', async () => {
      await exportReport();

      expect(reportRepository.getSessionReportData.mock.calls).toEqual([['sess-1', 'room-1']]);
    });

    it('loads the official grades of the session problem', async () => {
      await exportReport();

      expect(getProblemGrades.executeWithSessionGrades.mock.calls).toEqual([
        [{ roomId: 'room-1', problemId: 'prob-1', tutorId: 'tutor-1' }],
      ]);
    });

    it('returns the file produced by the report generator', async () => {
      const result = await useCase.execute({
        sessionId: 'sess-1',
        format: ReportFileFormat.PDF,
        tutorId: 'tutor-1',
      });

      expect(result).toBe(sampleReportFile);
    });

    it('describes the document with the session title plus identification', async () => {
      await exportReport();

      expect(generatedDocument()).toMatchObject({
        format: ReportFileFormat.PDF,
        title: 'Relatório da sessão — Abertura',
        fileName: 'relatorio-sessao-p1-s1',
        identification: [
          { label: 'Turma', value: 'Turma A — Medicina 2026.2' },
          { label: 'Problema', value: 'Problema 1 — Dor torácica aguda' },
          { label: 'Sessão', value: 'Sessão 1 — Abertura' },
          { label: 'Data', value: '14/10/2026' },
        ],
      });
    });

    it('produces exactly the data table plus the feedback section', async () => {
      await exportReport();

      expect(generatedDocument().sections).toHaveLength(2);
    });

    it('builds the session data table with one row per student', async () => {
      await exportReport();

      expect(generatedDocument().sections[0]).toEqual({
        kind: 'table',
        title: 'Dados da sessão',
        columns: [
          { header: 'Aluno', type: ReportColumnType.TEXT },
          { header: 'Matrícula', type: ReportColumnType.TEXT },
          { header: 'Chamada', type: ReportColumnType.TEXT },
          { header: 'Papel', type: ReportColumnType.TEXT },
          { header: 'Marcações', type: ReportColumnType.TEXT },
          { header: 'Situação da nota', type: ReportColumnType.TEXT },
          { header: 'Nota', type: ReportColumnType.NUMBER, decimals: 1 },
        ],
        rows: [
          [
            'Ana Souza',
            '2026001',
            'Presente',
            'Coordenador',
            'Participativa, Pontual',
            'Nota enviada',
            8.7,
          ],
          [
            'Bruno Lima',
            '2026002',
            'Atrasado',
            'Secretário da mesa',
            'Atraso leve',
            'Rascunho',
            null,
          ],
          ['Carlos Dias', null, 'Não registrada', null, null, 'Não registrada', null],
        ],
      });
    });

    it('lists the general feedback before each student feedback', async () => {
      await exportReport();

      expect(generatedDocument().sections[1]).toEqual({
        kind: 'text',
        title: 'Feedbacks da sessão',
        entries: [
          {
            label: 'Geral (Autor: Prof. Carlos)',
            text: 'Sessão muito produtiva com participação ativa de todos.',
          },
          { label: 'Ana Souza (Autor: Prof. Carlos)', text: 'Ótima condução da discussão.' },
          { label: 'Bruno Lima', text: null },
          { label: 'Carlos Dias', text: null },
        ],
      });
    });
  });

  describe('session grade source', () => {
    const exportWith = async (
      studentData: SessionReportStudentData,
      grade: SessionGrade,
      exactGrade?: number,
    ) => {
      reportRepository.getSessionReportData.mockResolvedValue({
        ...baseSessionReportData,
        students: [studentData],
      });
      getProblemGrades.executeWithSessionGrades.mockResolvedValue(
        gradesFor({ [studentData.studentId]: grade }, { [studentData.studentId]: exactGrade }),
      );
      await exportReport();
      return tableRows()[0]!;
    };

    it('uses the planning poker decision as the session grade with one decimal place', async () => {
      const row = await exportWith(
        student({}),
        sessionGrade({
          nota: 8.8,
          situacao: 'AVALIADA',
          modalidade: 'PARES',
          pares: { nota: 8.8, situacao: 'AVALIADA', origem: 'PLANNING_POKER' },
        }),
        8.75,
      );

      expect(row.slice(5)).toEqual(['Nota enviada', 8.8]);
    });

    it('uses the peer form grade as the session grade', async () => {
      const row = await exportWith(
        student({}),
        sessionGrade({
          nota: 7.3,
          situacao: 'AVALIADA',
          modalidade: 'PARES',
          pares: { nota: 7.3, situacao: 'AVALIADA', origem: 'FORMULARIO' },
        }),
        7.25,
      );

      expect(row.slice(5)).toEqual(['Nota enviada', 7.3]);
    });

    it('uses the self-assessment grade as the session grade', async () => {
      const row = await exportWith(
        student({}),
        sessionGrade({ nota: 9.1, situacao: 'AVALIADA', modalidade: 'AUTOAVALIACAO' }),
        9.125,
      );

      expect(row.slice(5)).toEqual(['Nota enviada', 9.1]);
    });

    it.each([
      ['AUSENTE', 'ABSENT', 0, 'Ausente'],
      ['JUSTIFICADA', 'EXCUSED', null, 'Falta justificada'],
    ])(
      'labels a %s student with the grade from the grades module',
      async (situacao, attendanceStatus, nota, label) => {
        const row = await exportWith(
          student({ attendanceStatus }),
          sessionGrade({ nota, situacao, modalidade: 'PARES' }),
        );

        expect(row.slice(5)).toEqual([label, nota]);
      },
    );

    it('gives precedence to absence over a submitted evaluation', async () => {
      const row = await exportWith(
        student({
          attendanceStatus: 'ABSENT',
          evaluationStatus: EvaluationStatus.SUBMITTED,
        }),
        sessionGrade({ nota: 0, situacao: 'AUSENTE', modalidade: 'TUTOR' }),
        0,
      );

      expect(row.slice(5)).toEqual(['Ausente', 0]);
    });

    it('keeps a peer modality pending even when a stale tutor draft exists', async () => {
      const row = await exportWith(
        student({ evaluationStatus: EvaluationStatus.DRAFT }),
        sessionGrade({ modalidade: 'PARES' }),
      );

      expect(row.slice(5)).toEqual(['Não registrada', null]);
    });

    it('marks a student missing from the grades response as not recorded', async () => {
      reportRepository.getSessionReportData.mockResolvedValue({
        ...baseSessionReportData,
        students: [student({ studentId: 'stud-unknown' })],
      });

      await exportReport();

      expect(tableRows()[0]!.slice(5)).toEqual(['Não registrada', null]);
    });
  });

  describe('display options', () => {
    describe('hidden names without feedback', () => {
      const exportAnonymousWithoutFeedback = () =>
        exportReport({
          format: ReportFileFormat.XLSX,
          ocultarNome: true,
          mostrarFeedBack: false,
        });

      it('hides student names and roles while keeping the rest of the row', async () => {
        await exportAnonymousWithoutFeedback();

        expect(tableRows()[0]).toEqual([
          '2026001',
          'Presente',
          'Participativa, Pontual',
          'Nota enviada',
          8.7,
        ]);
      });

      it('omits the feedback section when requested', async () => {
        await exportAnonymousWithoutFeedback();

        expect(generatedDocument().sections).toHaveLength(1);
      });

      it('omits the student and role columns even when the report has no students', async () => {
        reportRepository.getSessionReportData.mockResolvedValue({
          ...baseSessionReportData,
          students: [],
        });

        await exportReport({ format: ReportFileFormat.XLSX, ocultarNome: true });

        expect(generatedDocument().sections[0]).toMatchObject({
          kind: 'table',
          columns: [
            { header: 'Matrícula' },
            { header: 'Chamada' },
            { header: 'Marcações' },
            { header: 'Situação da nota' },
            { header: 'Nota' },
          ],
          rows: [],
        });
      });
    });

    it('uses the student registration instead of their name in visible feedback labels', async () => {
      await exportReport({ ocultarNome: true });

      const feedbackSection = generatedDocument().sections[1] as ReportTextSection;
      expect(feedbackSection.kind).toBe('text');
      expect(feedbackSection.entries[1]?.label).toBe('2026001 (Autor: Prof. Carlos)');
      expect(feedbackSection.entries.map((entry) => entry.label)).not.toContain('Ana Souza');
    });

    it('normalizes blank feedbacks to null without the author suffix', async () => {
      reportRepository.getSessionReportData.mockResolvedValue({
        ...baseSessionReportData,
        generalFeedback: { text: '   ', authorName: 'Prof. Carlos' },
        students: [
          student({ feedback: { text: '', authorName: 'Prof. Carlos' } }),
          student({
            studentId: 'stud-2',
            name: 'Bruno Lima',
            feedback: { text: '   \n ', authorName: 'Prof. Carlos' },
          }),
        ],
      });

      await exportReport();

      expect(generatedDocument().sections[1]).toMatchObject({
        kind: 'text',
        entries: [
          { label: 'Ana Souza', text: null },
          { label: 'Bruno Lima', text: null },
        ],
      });
    });

    it('leaves the role score out of the report even when the student has one', async () => {
      reportRepository.getSessionReportData.mockResolvedValue({
        ...baseSessionReportData,
        students: [
          student({
            role: 'COORDINATOR',
            roleScore: 10.0,
            evaluationStatus: EvaluationStatus.SUBMITTED,
            appliedBonus: 5.0,
          }),
          student({
            studentId: 'stud-2',
            role: 'BOARD_SECRETARY',
            roleScore: 10.0,
            evaluationStatus: EvaluationStatus.SUBMITTED,
            appliedBonus: null,
          }),
          student({ studentId: 'stud-3', role: 'COORDINATOR', roleScore: 7.5 }),
        ],
      });

      await exportReport();

      expect(generatedDocument().sections[0]).toMatchObject({
        kind: 'table',
        columns: [
          { header: 'Aluno' },
          { header: 'Matrícula' },
          { header: 'Chamada' },
          { header: 'Papel' },
          { header: 'Marcações' },
          { header: 'Situação da nota' },
          { header: 'Nota' },
        ],
      });
      expect(tableRows().every((row) => row.length === 7)).toBe(true);
      expect(tableRows().flat()).not.toContain(5.0);
    });
  });

  describe('missing data and failures', () => {
    it('handles missing data gracefully without errors', async () => {
      reportRepository.getSessionReportData.mockResolvedValue({
        room: { id: 'room-1', name: 'Turma Vazia', courseCode: '', semester: '' },
        problem: { id: 'prob-1', title: 'Problema Sem Ordem', orderIndex: null },
        session: { id: 'sess-1', title: 'Sessão Sem Ordem', orderIndex: null, date: '' },
        students: [],
        generalFeedback: null,
      });
      getProblemGrades.executeWithSessionGrades.mockResolvedValue(gradesFor({}));

      await exportReport();

      const document = generatedDocument();
      expect(document.fileName).toBe('relatorio-sessao-Sessão Sem Ordem');
      expect(document.identification[3]!.value).toBe('—');
      expect(tableRows()).toHaveLength(0);
      expect(document.sections[1]).toMatchObject({ kind: 'text', entries: [] });
    });

    it('rejects with ForbiddenError when tutor has no access to room', async () => {
      sessionAccess.assertTutorCanAccessSessionById.mockRejectedValue(
        new ForbiddenError('Você não tem permissão para acessar ou modificar esta sala.'),
      );

      await expect(exportReport({ tutorId: 'unauthorized-tutor' })).rejects.toBeInstanceOf(
        ForbiddenError,
      );

      expect(reportRepository.getSessionReportData).not.toHaveBeenCalled();
      expect(getProblemGrades.executeWithSessionGrades).not.toHaveBeenCalled();
      expect(reportGenerator.generate).not.toHaveBeenCalled();
    });

    it('rejects with NotFoundError when session does not exist', async () => {
      sessionAccess.assertTutorCanAccessSessionById.mockRejectedValue(
        new NotFoundError('Sessão não encontrada.'),
      );

      await expect(exportReport({ sessionId: 'nonexistent-session' })).rejects.toBeInstanceOf(
        NotFoundError,
      );

      expect(reportRepository.getSessionReportData).not.toHaveBeenCalled();
      expect(reportGenerator.generate).not.toHaveBeenCalled();
    });

    it('propagates ReportGenerationError when file generation fails', async () => {
      reportGenerator.generate.mockRejectedValue(new ReportGenerationError());

      await expect(exportReport()).rejects.toBeInstanceOf(ReportGenerationError);
    });
  });
});
