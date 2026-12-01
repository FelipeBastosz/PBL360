import { ReportColumnType, ReportFileFormat } from '@/report-files/domain/report-document';
import {
  buildProblemReport,
  justifiedReportGrades,
  reportFeedbacks,
  reportMarcacoes,
  reportProblemWithoutOrder,
} from '../../../testing/report-document-problem.fixture';

const sessionGradeColumns = [
  { header: 'Abertura', type: ReportColumnType.NUMBER, decimals: 1 },
  { header: 'Fechamento', type: ReportColumnType.NUMBER, decimals: 1 },
  { header: 'Nota final', type: ReportColumnType.NUMBER, decimals: 1 },
];

const titlesOf = (overrides: Parameters<typeof buildProblemReport>[0]) =>
  buildProblemReport(overrides).sections.map((section) => section.title);

const findSection = (overrides: Parameters<typeof buildProblemReport>[0], title: string) =>
  buildProblemReport(overrides).sections.find((section) => section.title === title);

describe('problem-report-document.helper', () => {
  describe('full report with grades plus every feedback section', () => {
    const fullReport = () => buildProblemReport({ format: ReportFileFormat.PDF });

    it('describes the report file metadata', () => {
      const doc = fullReport();

      expect(doc).toMatchObject({
        format: ReportFileFormat.PDF,
        title: 'Relatório do problema',
        fileName: 'relatorio-problema-1-Turma A — Medicina',
        repeatIdentification: true,
      });
      expect(doc.identification).toEqual([
        { label: 'Turma', value: 'Turma A — Medicina' },
        { label: 'Disciplina', value: 'MED101' },
        { label: 'Semestre', value: '2026.2' },
        { label: 'Problema', value: 'Problema 1 — Dor torácica' },
      ]);
    });

    it('builds six sections', () => {
      expect(fullReport().sections).toHaveLength(6);
    });

    it('opens with the session grades table', () => {
      expect(fullReport().sections[0]).toEqual({
        kind: 'table',
        title: 'Notas por sessão',
        columns: [
          { header: 'Aluno', type: ReportColumnType.TEXT },
          { header: 'Matrícula', type: ReportColumnType.TEXT },
          ...sessionGradeColumns,
        ],
        rows: [
          ['Ana Souza', '20260001', 8.5, 9.0, 8.75],
          ['Bruno Lima', null, 7.0, null, null],
        ],
      });
    });

    it('lists pending evaluations in the second section', () => {
      expect(fullReport().sections[1]).toEqual({
        kind: 'table',
        title: 'Pendências de avaliação',
        columns: [
          { header: 'Aluno', type: ReportColumnType.TEXT },
          { header: 'Matrícula', type: ReportColumnType.TEXT },
          { header: 'Sessão pendente', type: ReportColumnType.TEXT },
        ],
        rows: [['Bruno Lima', null, 'Fechamento']],
      });
    });

    it('shows the general problem feedback in the third section', () => {
      expect(fullReport().sections[2]).toEqual({
        kind: 'text',
        title: 'Feedback geral do problema',
        entries: [{ label: 'Turma (Autor: Prof. Carlos)', text: 'A turma evoluiu muito bem.' }],
      });
    });

    it('shows session feedbacks in the fourth section', () => {
      expect(fullReport().sections[3]).toEqual({
        kind: 'text',
        title: 'Feedbacks das sessões',
        entries: [
          {
            label: 'Ana Souza — Abertura (Autor: Prof. Carlos)',
            text: 'Excelente participação na abertura.',
          },
        ],
      });
    });

    it('shows individual feedbacks in the fifth section', () => {
      expect(fullReport().sections[4]).toEqual({
        kind: 'text',
        title: 'Feedbacks individuais',
        entries: [
          {
            label: 'Ana Souza (Autor: Profa. Maria)',
            text: 'Desempenho consistente em todo o problema.',
          },
        ],
      });
    });

    it('closes with the report information section', () => {
      expect(fullReport().sections[5]).toEqual({
        kind: 'text',
        title: 'Informações do relatório',
        entries: [
          {
            label: 'Critérios e notas',
            text: 'Notas das sessões consolidadas a partir das avaliações do professor e dos pesos cadastrados. A nota final pondera as notas das sessões disponíveis.',
          },
          {
            label: 'Pendências e faltas justificadas',
            text: 'Notas ausentes (— no PDF e células vazias no Excel) correspondem a sessões pendentes de avaliação ou com falta justificada. Faltas justificadas são desconsideradas no cálculo da nota final. Pendências de avaliação ativas são detalhadas na seção "Pendências de avaliação".',
          },
        ],
      });
    });
  });

  describe('file name with optional data missing', () => {
    it('handles missing orderIndex by using problem title in fileName', () => {
      const doc = buildProblemReport({
        problem: reportProblemWithoutOrder,
        feedbacks: [],
        format: ReportFileFormat.XLSX,
      });

      expect(doc.fileName).toBe('relatorio-problema-Problema 1 — Dor torácica-Turma A — Medicina');
    });
  });

  describe('report without feedbacks', () => {
    it('keeps only the four mandatory sections when there are no feedbacks', () => {
      expect(titlesOf({ feedbacks: [] })).toEqual([
        'Notas por sessão',
        'Pendências de avaliação',
        'Feedback geral do problema',
        'Informações do relatório',
      ]);
    });

    it('shows a null general feedback for the class when there are no feedbacks', () => {
      expect(buildProblemReport({ feedbacks: [] }).sections[2]).toEqual({
        kind: 'text',
        title: 'Feedback geral do problema',
        entries: [{ label: 'Turma', text: null }],
      });
    });

    it('omits the pendency section when the only missing session is justified', () => {
      expect(
        findSection({ grades: justifiedReportGrades, feedbacks: [] }, 'Pendências de avaliação'),
      ).toBeUndefined();
    });
  });

  describe('with ocultarNomes enabled', () => {
    const anonymousReport = () => buildProblemReport({ ocultarNomes: true });

    it('drops the student name column from the grades table', () => {
      expect(anonymousReport().sections[0]).toEqual({
        kind: 'table',
        title: 'Notas por sessão',
        columns: [{ header: 'Matrícula', type: ReportColumnType.TEXT }, ...sessionGradeColumns],
        rows: [
          ['20260001', 8.5, 9.0, 8.75],
          [null, 7.0, null, null],
        ],
      });
    });

    it('drops the student name column from the pendencies table', () => {
      expect(anonymousReport().sections[1]).toEqual({
        kind: 'table',
        title: 'Pendências de avaliação',
        columns: [
          { header: 'Matrícula', type: ReportColumnType.TEXT },
          { header: 'Sessão pendente', type: ReportColumnType.TEXT },
        ],
        rows: [[null, 'Fechamento']],
      });
    });

    it('labels session feedbacks by registration', () => {
      expect(anonymousReport().sections[3]).toEqual({
        kind: 'text',
        title: 'Feedbacks das sessões',
        entries: [
          {
            label: 'Matrícula: 20260001 — Abertura (Autor: Prof. Carlos)',
            text: 'Excelente participação na abertura.',
          },
        ],
      });
    });

    it('labels individual feedbacks by registration', () => {
      expect(anonymousReport().sections[4]).toEqual({
        kind: 'text',
        title: 'Feedbacks individuais',
        entries: [
          {
            label: 'Matrícula: 20260001 (Autor: Profa. Maria)',
            text: 'Desempenho consistente em todo o problema.',
          },
        ],
      });
    });

    it('formats observation tags table with ocultarNomes: true', () => {
      expect(
        findSection({ marcacoes: reportMarcacoes, ocultarNomes: true }, 'Marcações das sessões'),
      ).toEqual({
        kind: 'table',
        title: 'Marcações das sessões',
        columns: [
          { header: 'Matrícula', type: ReportColumnType.TEXT },
          { header: 'Sessão', type: ReportColumnType.TEXT },
          { header: 'Marcações', type: ReportColumnType.TEXT },
        ],
        rows: [
          ['20260001', 'Abertura', 'Participativo, Pontual'],
          [null, 'Abertura', 'Disperso'],
        ],
      });
    });
  });

  describe('observation tags', () => {
    it('includes observation tags section when marcacoes are provided', () => {
      const tagsSection = findSection({ marcacoes: reportMarcacoes }, 'Marcações das sessões');

      expect(tagsSection).toBeDefined();
      expect(tagsSection).toEqual({
        kind: 'table',
        title: 'Marcações das sessões',
        columns: [
          { header: 'Aluno', type: ReportColumnType.TEXT },
          { header: 'Matrícula', type: ReportColumnType.TEXT },
          { header: 'Sessão', type: ReportColumnType.TEXT },
          { header: 'Marcações', type: ReportColumnType.TEXT },
        ],
        rows: [
          ['Ana Souza', '20260001', 'Abertura', 'Participativo, Pontual'],
          ['Bruno Lima', null, 'Abertura', 'Disperso'],
        ],
      });
    });
  });

  describe('display flags', () => {
    it('omits feedbacks when feedbacks is null or mostrarFeedback is false', () => {
      const nullTitles = titlesOf({ feedbacks: null, marcacoes: reportMarcacoes });
      const hiddenTitles = titlesOf({ marcacoes: reportMarcacoes, mostrarFeedback: false });

      expect(nullTitles.some((title) => title.includes('Feedback'))).toBe(false);
      expect(nullTitles.some((title) => title === 'Marcações das sessões')).toBe(true);
      expect(hiddenTitles.some((title) => title.includes('Feedback'))).toBe(false);
    });

    it('omits marcacoes when marcacoes is null or mostrarMarcacoes is false', () => {
      const nullTitles = titlesOf({ marcacoes: null });
      const hiddenTitles = titlesOf({ marcacoes: reportMarcacoes, mostrarMarcacoes: false });

      expect(nullTitles.some((title) => title === 'Marcações das sessões')).toBe(false);
      expect(nullTitles.some((title) => title.includes('Feedback'))).toBe(true);
      expect(hiddenTitles.some((title) => title === 'Marcações das sessões')).toBe(false);
    });

    it('keeps grades with pendencies when feedbacks plus marcacoes are hidden', () => {
      expect(
        titlesOf({ marcacoes: reportMarcacoes, mostrarFeedback: false, mostrarMarcacoes: false }),
      ).toEqual(['Notas por sessão', 'Pendências de avaliação', 'Informações do relatório']);
    });

    it('omits pendencies section when mostrarPendencias is false', () => {
      expect(
        titlesOf({ marcacoes: reportMarcacoes, mostrarPendencias: false }).some(
          (title) => title === 'Pendências de avaliação',
        ),
      ).toBe(false);
    });

    it('keeps only grades with report info when all three display flags are false', () => {
      expect(
        titlesOf({
          marcacoes: reportMarcacoes,
          mostrarPendencias: false,
          mostrarFeedback: false,
          mostrarMarcacoes: false,
        }),
      ).toEqual(['Notas por sessão', 'Informações do relatório']);
    });
  });

  describe('blank feedback texts', () => {
    const blankFeedbacks = [
      { ...reportFeedbacks[0]!, text: '   ' },
      { ...reportFeedbacks[1]!, text: '' },
      { ...reportFeedbacks[2]!, text: '  \n ' },
    ];

    it('normalizes a blank general feedback to null', () => {
      expect(findSection({ feedbacks: blankFeedbacks }, 'Feedback geral do problema')).toEqual({
        kind: 'text',
        title: 'Feedback geral do problema',
        entries: [{ label: 'Turma', text: null }],
      });
    });

    it('omits session feedbacks whose text is blank', () => {
      expect(findSection({ feedbacks: blankFeedbacks }, 'Feedbacks das sessões')).toBeUndefined();
    });

    it('omits individual feedbacks whose text is blank', () => {
      expect(findSection({ feedbacks: blankFeedbacks }, 'Feedbacks individuais')).toBeUndefined();
    });
  });
});
