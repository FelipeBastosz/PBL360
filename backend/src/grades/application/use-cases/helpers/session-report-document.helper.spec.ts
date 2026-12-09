import { AttendanceStatus } from '@/sessions/domain/enums/attendance-status.enum';
import { SessionRole } from '@/sessions/domain/enums/session-role.enum';
import { EvaluationStatus } from '@/evaluations/domain/enums/evaluation-status.enum';
import { ReportColumnType, ReportFileFormat } from '@/report-files/domain/report-document';
import type { SessionReportData } from '@/sessions/domain/repositories/session-report.repository';
import {
  buildSessionFileName,
  buildSessionReportDocument,
  buildStudentRow,
  formatSessionDate,
} from './session-report-document.helper';
import type { SessionReportGrades } from './session-report-grade.helper';

const reportData = (): SessionReportData => ({
  room: { id: 'room-1', name: 'Turma A', courseCode: 'EXA613', semester: '2026.2' },
  problem: { id: 'problem-1', title: 'Prontuário eletrônico', orderIndex: 2 },
  session: { id: 'session-1', title: 'Abertura', orderIndex: 1, date: '2026-10-07' },
  students: [
    {
      studentId: 'student-1',
      name: 'Ana',
      matricula: '2026001',
      attendanceStatus: AttendanceStatus.PRESENT,
      role: SessionRole.COORDINATOR,
      roleScore: 9,
      tags: ['Participou', 'Colaborou'],
      evaluationStatus: EvaluationStatus.SUBMITTED,
      appliedBonus: 1,
      feedback: { text: 'Boa participação', authorName: 'Tutor' },
    },
  ],
  generalFeedback: { text: '  Excelente discussão  ', authorName: 'Tutor' },
});

const reportGrades = (): SessionReportGrades =>
  new Map([
    [
      'student-1',
      {
        session: {
          sessaoId: 'session-1',
          situacao: 'AVALIADA',
          nota: 8,
          modalidade: 'TUTOR',
          autoavaliacao: { nota: null, situacao: 'NAO_LIBERADA' },
          pares: { nota: null, situacao: 'NAO_LIBERADA', origem: 'FORMULARIO' },
        },
        exactGrade: 8.34,
      },
    ],
  ]);

describe('session report document helper', () => {
  describe('formatSessionDate', () => {
    it.each([
      [null, '—'],
      ['2026-10-07T08:00:00Z', '07/10/2026'],
      [new Date('2026-10-07T00:00:00Z'), '07/10/2026'],
      ['invalid-date', 'invalid-date'],
    ])('formats %p as %p', (value, expected) => {
      expect(formatSessionDate(value)).toBe(expected);
    });
  });

  describe('buildStudentRow', () => {
    const student = reportData().students[0]!;
    const grade = { gradeStatus: 'Nota enviada', grade: 8.5 };

    it('builds a full row with the visible name, role, and joined tags', () => {
      expect(buildStudentRow(student, grade, false, true)).toEqual([
        'Ana',
        '2026001',
        'Presente',
        'Coordenador',
        'Participou, Colaborou',
        'Nota enviada',
        8.5,
      ]);
    });

    it('hides the name and role when student names are hidden', () => {
      expect(
        buildStudentRow(
          { ...student, role: 'Papel novo', attendanceStatus: null, tags: [] },
          grade,
          true,
          false,
        ),
      ).toEqual(['2026001', 'Não registrada', null, 'Nota enviada', 8.5]);
    });

    it('keeps unknown roles as typed when student names are visible', () => {
      expect(
        buildStudentRow(
          { ...student, role: 'Papel novo', attendanceStatus: null, tags: [] },
          grade,
          false,
          false,
        ),
      ).toEqual(['Ana', '2026001', 'Não registrada', 'Papel novo', null, 'Nota enviada', 8.5]);
    });

    it('leaves missing registration and role cells empty', () => {
      expect(
        buildStudentRow({ ...student, matricula: null, role: null, tags: [] }, grade, false, true),
      ).toEqual(['Ana', null, 'Presente', null, null, 'Nota enviada', 8.5]);
    });

    it('keeps an unknown attendance status as typed', () => {
      expect(
        buildStudentRow({ ...student, attendanceStatus: 'REMOTA' }, grade, false, false)[2],
      ).toBe('REMOTA');
    });
  });

  describe('buildSessionFileName', () => {
    it('uses the problem order with the session order when both exist', () => {
      expect(buildSessionFileName(reportData())).toBe('relatorio-sessao-p2-s1');
    });

    it('uses only the session order when the problem has no order', () => {
      const data = reportData();
      expect(
        buildSessionFileName({ ...data, problem: { ...data.problem, orderIndex: null } }),
      ).toBe('relatorio-sessao-s1');
    });

    it('falls back to the session title when no order is available', () => {
      const data = reportData();
      expect(
        buildSessionFileName({
          ...data,
          session: { ...data.session, orderIndex: null },
          problem: { ...data.problem, orderIndex: null },
        }),
      ).toBe('relatorio-sessao-Abertura');
    });
  });

  describe('buildSessionReportDocument', () => {
    it('builds the anonymized report with the feedback section when requested', () => {
      const document = buildSessionReportDocument(
        ReportFileFormat.PDF,
        reportData(),
        reportGrades(),
        {
          ocultarNome: true,
          mostrarFeedBack: true,
          mostrarMarcacoes: false,
        },
      );

      expect(document).toMatchObject({
        format: ReportFileFormat.PDF,
        title: 'Relatório da sessão — Abertura',
        fileName: 'relatorio-sessao-p2-s1',
        identification: [
          { label: 'Turma', value: 'Turma A' },
          { label: 'Problema', value: 'Problema 2 — Prontuário eletrônico' },
          { label: 'Sessão', value: 'Sessão 1 — Abertura' },
          { label: 'Data', value: '07/10/2026' },
        ],
        sections: [
          {
            kind: 'table',
            title: 'Dados da sessão',
            columns: [
              { header: 'Matrícula', type: ReportColumnType.TEXT },
              { header: 'Chamada', type: ReportColumnType.TEXT },
              { header: 'Marcações', type: ReportColumnType.TEXT },
              { header: 'Situação da nota', type: ReportColumnType.TEXT },
              { header: 'Nota', type: ReportColumnType.NUMBER, decimals: 1 },
            ],
            rows: [['2026001', 'Presente', null, 'Nota enviada', 8.3]],
          },
          {
            kind: 'text',
            title: 'Feedbacks da sessão',
            entries: [
              { label: 'Geral (Autor: Tutor)', text: '  Excelente discussão  ' },
              { label: '2026001 (Autor: Tutor)', text: 'Boa participação' },
            ],
          },
        ],
      });
    });

    it('omits the feedback section when mostrarFeedBack is false', () => {
      const withoutFeedback = buildSessionReportDocument(
        ReportFileFormat.XLSX,
        reportData(),
        reportGrades(),
        { mostrarFeedBack: false },
      );
      expect(withoutFeedback.sections).toHaveLength(1);
    });

    it('shows names with tags plus feedback by default', () => {
      const defaultOptions = buildSessionReportDocument(
        ReportFileFormat.PDF,
        reportData(),
        reportGrades(),
      );
      expect(defaultOptions.sections).toHaveLength(2);
      expect(defaultOptions.sections[0]).toMatchObject({
        rows: [
          [
            'Ana',
            '2026001',
            'Presente',
            'Coordenador',
            'Participou, Colaborou',
            'Nota enviada',
            8.3,
          ],
        ],
      });
    });

    it('drops order prefixes from the identification when orders are zero', () => {
      const data = reportData();
      const zeroOrder = buildSessionReportDocument(
        ReportFileFormat.PDF,
        {
          ...data,
          problem: { ...data.problem, orderIndex: 0 },
          session: { ...data.session, orderIndex: 0 },
        },
        reportGrades(),
      );
      expect(zeroOrder.identification.slice(1, 3)).toEqual([
        { label: 'Problema', value: 'Prontuário eletrônico' },
        { label: 'Sessão', value: 'Abertura' },
      ]);
    });
  });
});
