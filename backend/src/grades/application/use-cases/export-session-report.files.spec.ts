import { Workbook, type Worksheet } from 'exceljs';
import { EvaluationStatus } from '@/evaluations/domain/enums/evaluation-status.enum';
import {
  ReportFileFormat,
  type ReportDocument,
  type ReportFile,
} from '@/report-files/domain/report-document';
import { ReportFileService } from '@/report-files/application/services/report-file.service';
import { buildPdfDefinition } from '@/report-files/infrastructure/pdf/pdf-document-definition';
import { PdfmakeReportRenderer } from '@/report-files/infrastructure/pdf/pdfmake-report-renderer';
import { ExceljsReportRenderer } from '@/report-files/infrastructure/xlsx/exceljs-report-renderer';
import type { SessionAccessService } from '@/sessions/application/services/session-access.service';
import type {
  SessionReportData,
  SessionReportRepository,
} from '@/sessions/domain/repositories/session-report.repository';
import type { GradesResponseDto } from '../dtos/grades-response.dto';
import type { GetProblemGradesUseCase } from './get-problem-grades.use-case';
import type { ProblemGradesWithSessionGrades } from './helpers/get-problem-grades.helper';
import { ExportSessionReportUseCase } from './export-session-report.use-case';

type SessionGrade = GradesResponseDto['alunos'][number]['sessoes'][number];

const notEvaluated = { nota: null, situacao: 'NAO_LIBERADA' };

const officialGrade = (
  alunoId: string,
  grade: Pick<SessionGrade, 'nota' | 'situacao'>,
): GradesResponseDto['alunos'][number] => ({
  alunoId,
  nome: alunoId,
  matricula: null,
  sessoes: [
    {
      sessaoId: 'sess-301',
      modalidade: 'TUTOR',
      autoavaliacao: notEvaluated,
      pares: notEvaluated,
      ...grade,
    },
  ],
  notaFinal: grade.nota,
  autoavaliacao: notEvaluated,
  pares: notEvaluated,
});

const officialGrades: ProblemGradesWithSessionGrades = {
  response: {
    sessoes: [],
    alunos: [
      officialGrade('stud-1', { nota: 9, situacao: 'AVALIADA' }),
      officialGrade('stud-2', { nota: null, situacao: 'PENDENTE' }),
      officialGrade('stud-3', { nota: null, situacao: 'JUSTIFICADA' }),
      officialGrade('stud-4', { nota: 0, situacao: 'AUSENTE' }),
      officialGrade('stud-5', { nota: null, situacao: 'PENDENTE' }),
    ],
    mediaTurma: null,
    versoesFormula: { sessao: null, problema: null },
  },
  sessionGrades: [
    { session_id: 'sess-301', student_id: 'stud-1', grade: 8.975 },
    { session_id: 'sess-301', student_id: 'stud-2', grade: null },
    { session_id: 'sess-301', student_id: 'stud-3', grade: null },
    { session_id: 'sess-301', student_id: 'stud-4', grade: 0 },
    { session_id: 'sess-301', student_id: 'stud-5', grade: null },
  ],
};

describe('ExportSessionReportUseCase - File Acceptance & Content Comparison', () => {
  let sessionAccess: jest.Mocked<SessionAccessService>;
  let reportRepository: jest.Mocked<SessionReportRepository>;
  let pdfReport: ReportFile;
  let anonymousPdfReport: ReportFile;
  let xlsxReport: ReportFile;
  let anonymousXlsxReport: ReportFile;
  let workbook: Workbook;
  let anonymousWorkbook: Workbook;
  let pdfRenderer: PdfmakeReportRenderer;
  const renderedPdfDocuments: ReportDocument[] = [];

  const fullSessionData: SessionReportData = {
    room: {
      id: 'room-101',
      name: 'Turma A — Medicina 2026.2',
      courseCode: 'MED101',
      semester: '2026.2',
    },
    problem: {
      id: 'prob-201',
      title: 'Dor torácica aguda e dispneia',
      orderIndex: 2,
    },
    session: {
      id: 'sess-301',
      title: 'Discussão clínica e fechamento',
      orderIndex: 3,
      date: '2026-10-20',
    },
    students: [
      {
        studentId: 'stud-1',
        name: 'Ana Souza',
        matricula: '2026001',
        attendanceStatus: 'PRESENT',
        role: 'COORDINATOR',
        roleScore: 9.5,
        tags: ['Participativo', 'Liderança'],
        evaluationStatus: EvaluationStatus.SUBMITTED,
        appliedBonus: 9.5,
        feedback: {
          text: 'Excelente condução do grupo e clareza na formulação das hipóteses.',
          authorName: 'Prof. Carlos',
        },
      },
      {
        studentId: 'stud-2',
        name: 'Bruno Lima',
        matricula: '2026002',
        attendanceStatus: 'LATE',
        role: 'BOARD_SECRETARY',
        roleScore: 8.0,
        tags: ['Atraso justificado'],
        evaluationStatus: EvaluationStatus.DRAFT,
        appliedBonus: null,
        feedback: {
          text: 'Boa síntese no quadro, atentar para pontualidade.',
          authorName: 'Prof. Carlos',
        },
      },
      {
        studentId: 'stud-3',
        name: 'Carlos Dias',
        matricula: '2026003',
        attendanceStatus: 'EXCUSED',
        role: 'TABLE_SECRETARY',
        roleScore: null,
        tags: [],
        evaluationStatus: null,
        appliedBonus: null,
        feedback: null,
      },
      {
        studentId: 'stud-4',
        name: 'Daniela Castro',
        matricula: null,
        attendanceStatus: 'ABSENT',
        role: null,
        roleScore: null,
        tags: ['Falta'],
        evaluationStatus: EvaluationStatus.SUBMITTED,
        appliedBonus: null,
        feedback: null,
      },
      {
        studentId: 'stud-5',
        name: 'Eduardo Ramos',
        matricula: null,
        attendanceStatus: null,
        role: null,
        roleScore: null,
        tags: [],
        evaluationStatus: null,
        appliedBonus: null,
        feedback: null,
      },
    ],
    generalFeedback: {
      text: 'O grupo demonstrou excelente maturidade na formulação dos diagnósticos diferenciais.',
      authorName: 'Prof. Carlos',
    },
  };

  beforeAll(async () => {
    sessionAccess = {
      assertTutorCanAccessSessionById: jest.fn().mockResolvedValue({
        session: { id: 'sess-301', problemId: 'prob-201' },
        roomId: 'room-101',
      }),
    } as unknown as jest.Mocked<SessionAccessService>;
    reportRepository = {
      getSessionReportData: jest.fn().mockResolvedValue(fullSessionData),
    };
    pdfRenderer = new PdfmakeReportRenderer();
    const originalPdfRender = pdfRenderer.render.bind(pdfRenderer);
    jest.spyOn(pdfRenderer, 'render').mockImplementation(async (document) => {
      renderedPdfDocuments.push(document);
      return originalPdfRender(document);
    });
    const reportGenerator = new ReportFileService(pdfRenderer, new ExceljsReportRenderer());
    const getProblemGrades = {
      executeWithSessionGrades: jest.fn().mockResolvedValue(officialGrades),
    };
    const useCase = new ExportSessionReportUseCase(
      sessionAccess,
      reportRepository,
      reportGenerator,
      getProblemGrades as unknown as GetProblemGradesUseCase,
    );
    pdfReport = await useCase.execute({
      sessionId: 'sess-301',
      format: ReportFileFormat.PDF,
      tutorId: 'tutor-1',
    });
    anonymousPdfReport = await useCase.execute({
      sessionId: 'sess-301',
      format: ReportFileFormat.PDF,
      tutorId: 'tutor-1',
      ocultarNome: true,
    });
    xlsxReport = await useCase.execute({
      sessionId: 'sess-301',
      format: ReportFileFormat.XLSX,
      tutorId: 'tutor-1',
    });
    anonymousXlsxReport = await useCase.execute({
      sessionId: 'sess-301',
      format: ReportFileFormat.XLSX,
      tutorId: 'tutor-1',
      ocultarNome: true,
    });
    workbook = new Workbook();
    await workbook.xlsx.load(
      xlsxReport.content as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
    anonymousWorkbook = new Workbook();
    await anonymousWorkbook.xlsx.load(
      anonymousXlsxReport.content as unknown as Parameters<typeof anonymousWorkbook.xlsx.load>[0],
    );
  }, 30000);

  const sheetRowsValues = (sheet: Worksheet): unknown[] => {
    const values: unknown[] = [];
    sheet.eachRow((row) => values.push(...(row.values as unknown[])));
    return values;
  };

  const sheetRow = (
    sheetName: string,
    rowNumber: number,
    columns: number,
    targetWorkbook: Workbook = workbook,
  ) => {
    const row = targetWorkbook.getWorksheet(sheetName)!.getRow(rowNumber);
    return Array.from({ length: columns }, (_, index) => row.getCell(index + 1).value);
  };

  describe('access and data loading', () => {
    it('authorizes the tutor for the requested session on every export', () => {
      expect(sessionAccess.assertTutorCanAccessSessionById.mock.calls).toEqual([
        ['sess-301', 'tutor-1'],
        ['sess-301', 'tutor-1'],
        ['sess-301', 'tutor-1'],
        ['sess-301', 'tutor-1'],
      ]);
    });

    it('loads the session data from the room of the authorized session', () => {
      expect(reportRepository.getSessionReportData.mock.calls).toEqual([
        ['sess-301', 'room-101'],
        ['sess-301', 'room-101'],
        ['sess-301', 'room-101'],
        ['sess-301', 'room-101'],
      ]);
    });
  });

  describe('PDF file', () => {
    it('is served as a PDF file named by problem order plus session order', () => {
      expect({ contentType: pdfReport.contentType, fileName: pdfReport.fileName }).toEqual({
        contentType: 'application/pdf',
        fileName: 'relatorio-sessao-p2-s3.pdf',
      });
    });

    it('starts with the PDF file signature', () => {
      expect(pdfReport.content.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    });

    it('has the size of a rendered PDF document', () => {
      expect(pdfReport.content.length).toBeGreaterThan(1000);
    });

    it('renders the role column and role labels in the default pdfDefinition', () => {
      expect(renderedPdfDocuments).toHaveLength(2);
      const definition = buildPdfDefinition(renderedPdfDocuments[0]!, '');
      const serialized = JSON.stringify(definition);
      expect(serialized).toContain('Papel');
      expect(serialized).toContain('Coordenador');
      expect(serialized).toContain('Secretário do quadro');
      expect(serialized).toContain('Secretário da mesa');
    });

    it('renders an anonymized PDF with a valid signature and size', () => {
      expect(anonymousPdfReport.content.subarray(0, 5).toString('utf8')).toBe('%PDF-');
      expect(anonymousPdfReport.content.length).toBeGreaterThan(1000);
      const definition = buildPdfDefinition(renderedPdfDocuments[1]!, '');
      expect(JSON.stringify(definition)).not.toMatch(
        /Papel|Coordenador|Secretário do quadro|Secretário da mesa/,
      );
      expect(JSON.stringify(definition)).not.toMatch(/"text":"Aluno","style":"tableHeader"/);
    });
  });

  describe('Excel file', () => {
    it('is served as a spreadsheet named by problem order plus session order', () => {
      expect({ contentType: xlsxReport.contentType, fileName: xlsxReport.fileName }).toEqual({
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: 'relatorio-sessao-p2-s3.xlsx',
      });
    });

    it('starts with the zip file signature', () => {
      expect(xlsxReport.content.subarray(0, 2).toString('utf8')).toBe('PK');
    });

    it('has the size of a rendered workbook', () => {
      expect(xlsxReport.content.length).toBeGreaterThan(1000);
    });

    it('contains one worksheet per report section', () => {
      expect(workbook.worksheets.map((ws) => ws.name)).toEqual([
        'Dados da sessão',
        'Feedbacks da sessão',
      ]);
    });
  });

  describe('session data worksheet', () => {
    it('is found by its section title', () => {
      expect(workbook.getWorksheet('Dados da sessão')).toBeDefined();
    });

    it('opens with the report title naming the session', () => {
      expect(workbook.getWorksheet('Dados da sessão')!.getCell('A1').value).toContain(
        'Relatório da sessão — Discussão clínica e fechamento',
      );
    });

    it('writes the section heading followed by the room identification', () => {
      const sheet = workbook.getWorksheet('Dados da sessão')!;
      expect([
        sheet.getCell('A2').value,
        sheet.getCell('A3').value,
        sheet.getCell('B3').value,
      ]).toEqual(['Dados da sessão', 'Turma', 'Turma A — Medicina 2026.2']);
    });

    it('writes the seven table headers on row 8', () => {
      expect(sheetRow('Dados da sessão', 8, 7)).toEqual([
        'Aluno',
        'Matrícula',
        'Chamada',
        'Papel',
        'Marcações',
        'Situação da nota',
        'Nota',
      ]);
    });

    it('fills no cell beyond the seven header columns', () => {
      expect(workbook.getWorksheet('Dados da sessão')!.getRow(8).cellCount).toBe(7);
    });

    it('uses five anonymized columns and validates every student row', () => {
      const sheet = anonymousWorkbook.getWorksheet('Dados da sessão')!;
      expect(sheetRow('Dados da sessão', 8, 5, anonymousWorkbook)).toEqual([
        'Matrícula',
        'Chamada',
        'Marcações',
        'Situação da nota',
        'Nota',
      ]);
      expect(sheet.getRow(8).cellCount).toBe(5);
      expect(sheetRow('Dados da sessão', 9, 5, anonymousWorkbook)).toEqual([
        '2026001',
        'Presente',
        'Participativo, Liderança',
        'Nota enviada',
        9,
      ]);
      expect(sheetRow('Dados da sessão', 10, 5, anonymousWorkbook)).toEqual([
        '2026002',
        'Atrasado',
        'Atraso justificado',
        'Rascunho',
        null,
      ]);
      expect(sheetRow('Dados da sessão', 11, 5, anonymousWorkbook)).toEqual([
        '2026003',
        'Justificado',
        null,
        'Falta justificada',
        null,
      ]);
      expect(sheetRow('Dados da sessão', 12, 5, anonymousWorkbook)).toEqual([
        null,
        'Ausente',
        'Falta',
        'Ausente',
        0,
      ]);
      expect(sheetRow('Dados da sessão', 13, 5, anonymousWorkbook)).toEqual([
        null,
        'Não registrada',
        null,
        'Não registrada',
        null,
      ]);
      const values = sheetRowsValues(sheet);
      expect(values).not.toContain('Aluno');
      expect(values).not.toContain('Ana Souza');
      expect(values).not.toContain('Bruno Lima');
      expect(values).not.toContain('Carlos Dias');
      expect(values).not.toContain('Papel');
      expect(values).not.toContain('Coordenador');
      expect(values).not.toContain('Secretário do quadro');
      expect(values).not.toContain('Secretário da mesa');
    });

    it.each([
      [
        'Ana Souza',
        9,
        [
          'Ana Souza',
          '2026001',
          'Presente',
          'Coordenador',
          'Participativo, Liderança',
          'Nota enviada',
          9,
        ],
      ],
      [
        'Bruno Lima',
        10,
        [
          'Bruno Lima',
          '2026002',
          'Atrasado',
          'Secretário do quadro',
          'Atraso justificado',
          'Rascunho',
          null,
        ],
      ],
      [
        'Carlos Dias',
        11,
        [
          'Carlos Dias',
          '2026003',
          'Justificado',
          'Secretário da mesa',
          null,
          'Falta justificada',
          null,
        ],
      ],
      ['Daniela Castro', 12, ['Daniela Castro', null, 'Ausente', null, 'Falta', 'Ausente', 0]],
      [
        'Eduardo Ramos',
        13,
        ['Eduardo Ramos', null, 'Não registrada', null, null, 'Não registrada', null],
      ],
    ])('writes the session data of %s on row %i', (_name, rowNumber, values) => {
      expect(sheetRow('Dados da sessão', rowNumber, 7)).toEqual(values);
    });
  });

  describe('anonymized export (ocultarNome: true)', () => {
    it('omits both Aluno and Papel columns from the Excel worksheet', () => {
      expect(sheetRow('Dados da sessão', 8, 5, anonymousWorkbook)).toEqual([
        'Matrícula',
        'Chamada',
        'Marcações',
        'Situação da nota',
        'Nota',
      ]);
      expect(anonymousWorkbook.getWorksheet('Dados da sessão')!.getRow(8).cellCount).toBe(5);
      expect(sheetRow('Dados da sessão', 9, 5, anonymousWorkbook)).toEqual([
        '2026001',
        'Presente',
        'Participativo, Liderança',
        'Nota enviada',
        9,
      ]);
    });

    it('omits both Aluno and Papel columns and role labels from the PDF definition', () => {
      const pdfDefinition = buildPdfDefinition(renderedPdfDocuments[1]!, '<svg/>');
      const content = pdfDefinition.content as Array<{
        table?: { body: Array<Array<{ text?: string }>> };
      }>;
      const dataTable = content.find((item) => item?.table?.body)?.table;
      const headers = dataTable?.body[0]?.map((cell) => cell.text);
      const serialized = JSON.stringify(pdfDefinition.content);

      expect(headers).toEqual(['Matrícula', 'Chamada', 'Marcações', 'Situação da nota', 'Nota']);
      expect(serialized).not.toMatch(
        /Ana Souza|Bruno Lima|Carlos Dias|Papel|Coordenador|Secretário do quadro|Secretário da mesa/,
      );
      expect(serialized).toContain('2026001');
    });
  });

  describe('feedback worksheet', () => {
    it('is found by its feedback section title', () => {
      expect(workbook.getWorksheet('Feedbacks da sessão')).toBeDefined();
    });

    it('writes the feedback table headers on row 8', () => {
      expect(sheetRow('Feedbacks da sessão', 8, 2)).toEqual(['Item', 'Texto']);
    });

    it.each([
      [
        9,
        'Geral (Autor: Prof. Carlos)',
        'O grupo demonstrou excelente maturidade na formulação dos diagnósticos diferenciais.',
      ],
      [
        10,
        'Ana Souza (Autor: Prof. Carlos)',
        'Excelente condução do grupo e clareza na formulação das hipóteses.',
      ],
      [11, 'Bruno Lima (Autor: Prof. Carlos)', 'Boa síntese no quadro, atentar para pontualidade.'],
      [12, 'Carlos Dias', 'Não informado.'],
    ])('writes on row %i the feedback labeled %s', (rowNumber, label, text) => {
      expect(sheetRow('Feedbacks da sessão', rowNumber, 2)).toEqual([label, text]);
    });
  });
});
