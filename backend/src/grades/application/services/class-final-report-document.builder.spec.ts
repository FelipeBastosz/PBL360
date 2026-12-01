import type { DynamicContent } from 'pdfmake/interfaces';
import {
  ReportColumnType,
  ReportFileFormat,
  type ReportTableSection,
  type ReportTextSection,
} from '@/report-files/domain/report-document';
import { buildPdfDefinition } from '@/report-files/infrastructure/pdf/pdf-document-definition';
import { buildClassFinalReportFixture } from '../../testing/class-final-report.fixture';
import {
  cellFormats,
  cellValues,
  findRowByFirstCell,
  renderReportWorksheet,
  worksheetTexts,
} from '../../testing/report-document-workbook';
import { buildClassFinalReportDocument } from './class-final-report-document.builder';

const logo = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>';

const formats = [ReportFileFormat.PDF, ReportFileFormat.XLSX];

const firstTable = (format: ReportFileFormat, options?: { ocultarNomes: boolean }) =>
  buildClassFinalReportDocument(buildClassFinalReportFixture(), format, options)
    .sections[0] as ReportTableSection;

const buildTwentyProblemReport = () => {
  const report = buildClassFinalReportFixture();
  report.problemas = Array.from({ length: 20 }, (_, i) => ({
    id: `p-${i}`,
    titulo: `Problema ${i}`,
    ordem: i + 1,
  }));
  report.alunos[0]!.notasProblemas = report.problemas.map((problem, i) => ({
    problemaId: problem.id,
    notaFinal: i % 11,
  }));
  return report;
};

const twentyProblemPdf = () =>
  buildClassFinalReportDocument(buildTwentyProblemReport(), ReportFileFormat.PDF);

const twentyProblemTables = () =>
  twentyProblemPdf().sections.filter(
    (section): section is ReportTableSection => section.kind === 'table',
  );

type PdfTableNode = {
  table?: {
    headerRows: number;
    dontBreakRows: boolean;
    body: Array<Array<{ text: string }>>;
  };
};

const firstPdfTable = () => {
  const definition = buildPdfDefinition(
    buildClassFinalReportDocument(buildClassFinalReportFixture(), ReportFileFormat.PDF),
    logo,
  );
  return (definition.content as PdfTableNode[]).find((item) => item.table)?.table;
};

const fixtureWorksheet = (options?: { ocultarNomes: boolean }) =>
  renderReportWorksheet(
    buildClassFinalReportDocument(buildClassFinalReportFixture(), ReportFileFormat.XLSX, options),
    'Notas finais',
  );

describe('buildClassFinalReportDocument', () => {
  describe('consolidation per format', () => {
    it.each(formats)('identifies the classroom in %s', (format) => {
      const document = buildClassFinalReportDocument(buildClassFinalReportFixture(), format);

      expect(document.identification).toEqual([
        { label: 'Turma', value: 'Turma A' },
        { label: 'Disciplina', value: 'MED101' },
        { label: 'Semestre', value: '2026.2' },
      ]);
      expect(document.fileName).toBe('relatorio-final-MED101-2026.2-Turma A');
    });

    it.each(formats)('preserves the consolidated rows in %s', (format) => {
      expect(firstTable(format).rows).toEqual([
        ['Ana Souza', '00000001', 8, 0, null, 4, 'Parcial'],
        ['Bruno Lima', null, null, null, null, null, 'Pendente'],
        ['Carla Santos', '00000003', 8.3, 6.8, 8, 7.7, 'Completa'],
      ]);
    });

    it.each(formats)('types registrations as text with one-decimal grades in %s', (format) => {
      const table = firstTable(format);

      expect(table.columns[1]?.type).toBe(ReportColumnType.TEXT);
      expect(table.columns[2]).toMatchObject({ type: ReportColumnType.NUMBER, decimals: 1 });
    });

    it.each(formats)('leaves the source report untouched in %s', (format) => {
      const report = buildClassFinalReportFixture();
      const original = structuredClone(report);
      buildClassFinalReportDocument(report, format);

      expect(report).toEqual(original);
    });
  });

  describe('many problems split without losing or recalculating grades', () => {
    it('splits twenty problems into seven PDF tables of three problems', () => {
      const tables = twentyProblemTables();

      expect(tables).toHaveLength(7);
      expect(tables.map((table) => table.title)).toEqual([
        'Notas por problema — P1 a P3',
        'Notas por problema — P4 a P6',
        'Notas por problema — P7 a P9',
        'Notas por problema — P10 a P12',
        'Notas por problema — P13 a P15',
        'Notas por problema — P16 a P18',
        'Notas por problema — P19 a P20',
      ]);
    });

    it('starts every table after the first one on a new page', () => {
      expect(twentyProblemTables().map((table) => table.startOnNewPage)).toEqual([
        false,
        true,
        true,
        true,
        true,
        true,
        true,
      ]);
    });

    it('inserts a PDF page break before each continuation table', () => {
      const content = buildPdfDefinition(twentyProblemPdf(), logo).content as Array<{
        pageBreak?: string;
      }>;

      expect(content.filter((item) => item.pageBreak === 'before')).toHaveLength(6);
    });

    it('keeps every problem grade without recalculating it', () => {
      expect(twentyProblemTables().flatMap((table) => table.rows[0]!.slice(2, -2))).toEqual(
        Array.from({ length: 20 }, (_, i) => i % 11),
      );
    });

    it('limits every PDF table to seven columns', () => {
      expect(
        Math.max(...twentyProblemTables().map((table) => table.columns.length)),
      ).toBeLessThanOrEqual(7);
    });

    it('repeats the student identity in every PDF table', () => {
      expect(twentyProblemTables().map((table) => table.rows[0]?.slice(0, 2))).toEqual(
        Array.from({ length: 7 }, () => ['Ana Souza', '00000001']),
      );
    });

    it('repeats the general average with the status in every PDF table', () => {
      expect(twentyProblemTables().map((table) => table.rows[0]?.slice(-2))).toEqual(
        Array.from({ length: 7 }, () => [4, 'Parcial']),
      );
    });

    it('keeps all problems in a single Excel table', () => {
      const excel = buildClassFinalReportDocument(
        buildTwentyProblemReport(),
        ReportFileFormat.XLSX,
      );

      expect((excel.sections[0] as ReportTableSection).columns).toHaveLength(24);
    });
  });

  describe('PDF layout', () => {
    it('labels ranges by the actual problem order including a lone final problem', () => {
      const report = buildClassFinalReportFixture();
      report.problemas = [4, 7, 9, 12].map((order) => ({
        id: `p-${order}`,
        titulo: `Problema ${order}`,
        ordem: order,
      }));
      const document = buildClassFinalReportDocument(report, ReportFileFormat.PDF);

      expect(document.sections.slice(0, 2).map((section) => section.title)).toEqual([
        'Notas por problema — P4 a P9',
        'Notas por problema — P12',
      ]);
    });

    it('identifies the classroom on later PDF pages including table continuations', () => {
      const document = buildClassFinalReportDocument(
        buildClassFinalReportFixture(),
        ReportFileFormat.PDF,
      );
      const header = buildPdfDefinition(document, logo).header as DynamicContent;

      expect(header(2, 10, { width: 595, height: 842, orientation: 'portrait' })).toMatchObject({
        columns: [{}, { stack: [{}, { text: 'Turma A · MED101 · 2026.2' }] }],
      });
    });

    it('distinguishes downloads for classrooms with the same name in different semesters', () => {
      const report = buildClassFinalReportFixture();
      const first = buildClassFinalReportDocument(report, ReportFileFormat.PDF);
      report.sala.semestre = '2027.1';
      const next = buildClassFinalReportDocument(report, ReportFileFormat.PDF);

      expect(first.fileName).not.toBe(next.fileName);
      expect(next.fileName).toBe('relatorio-final-MED101-2027.1-Turma A');
    });

    it('repeats PDF table headers while keeping each student row on one page', () => {
      expect(firstPdfTable()).toMatchObject({
        headerRows: 1,
        dontBreakRows: true,
        widths: ['*', 'auto', '*', '*', '*', 'auto', 'auto'],
      });
    });

    it('labels PDF columns with each problem title', () => {
      expect(firstPdfTable()?.body[0]?.map((cell) => cell.text)).toEqual([
        'Aluno',
        'Matrícula',
        'P1 — Dor torácica',
        'P2 — Dispneia',
        'P3 — Cefaleia',
        'Média geral',
        'Situação',
      ]);
    });

    it('formats PDF grades with the grade display precision', () => {
      const table = firstPdfTable();

      expect(table?.body[1]?.map((cell) => cell.text)).toEqual([
        'Ana Souza',
        '00000001',
        '8,0',
        '0,0',
        '—',
        '4,0',
        'Parcial',
      ]);
      expect(table?.body[3]?.map((cell) => cell.text)).toContain('7,7');
    });
  });

  describe('Excel cells', () => {
    it('writes numeric grades with textual registrations in the student row', async () => {
      const row = findRowByFirstCell(await fixtureWorksheet(), 'Ana Souza');

      expect(row?.number).toBeGreaterThan(0);
      expect(cellValues(row, [2, 3, 4, 5, 6, 7])).toEqual(['00000001', 8, 0, null, 4, 'Parcial']);
    });

    it('formats the registration as text with a one-decimal average', async () => {
      const row = findRowByFirstCell(await fixtureWorksheet(), 'Ana Souza');

      expect(cellFormats(row, [2, 6])).toEqual(['@', '0.0']);
    });
  });

  describe('empty classroom', () => {
    it.each(formats)('explains an empty classroom in %s', (format) => {
      const report = buildClassFinalReportFixture();
      report.alunos = [];
      report.problemas = [];
      const section = buildClassFinalReportDocument(report, format)
        .sections[0] as ReportTextSection;

      expect(section.kind).toBe('text');
      expect(section.entries).toEqual(
        expect.arrayContaining([
          { label: 'Alunos', text: 'Nenhum aluno vinculado à turma.' },
          { label: 'Problemas', text: 'Nenhum problema cadastrado na turma.' },
        ]),
      );
    });

    it('keeps every student with a pending average when the classroom has no problems', () => {
      const report = buildClassFinalReportFixture();
      report.problemas = [];
      report.alunos = report.alunos.map((student) => ({
        ...student,
        notasProblemas: [],
        mediaGeral: null,
        isParcial: true,
      }));
      const section = buildClassFinalReportDocument(report, ReportFileFormat.PDF)
        .sections[0] as ReportTableSection;

      expect(section.rows).toHaveLength(3);
      expect(section.rows[0]).toEqual(['Ana Souza', '00000001', null, 'Pendente']);
    });
  });

  describe('with ocultarNomes enabled', () => {
    it.each(formats)('omits student names when ocultarNomes is true in %s', (format) => {
      const table = firstTable(format, { ocultarNomes: true });

      expect(table.columns.map((c) => c.header)).not.toContain('Aluno');
      expect(table.columns[0]).toEqual({ header: 'Matrícula', type: ReportColumnType.TEXT });
      expect(table.rows).toEqual([
        ['00000001', 8, 0, null, 4, 'Parcial'],
        [null, null, null, null, null, 'Pendente'],
        ['00000003', 8.3, 6.8, 8, 7.7, 'Completa'],
      ]);
    });

    it('starts the anonymous Excel row with the registration', async () => {
      const row = findRowByFirstCell(await fixtureWorksheet({ ocultarNomes: true }), '00000001');

      expect(row?.number).toBeGreaterThan(0);
      expect(cellValues(row, [1, 2, 5, 6])).toEqual(['00000001', 8, 4, 'Parcial']);
    });

    it('formats the anonymous Excel registration as text with a one-decimal average', async () => {
      const row = findRowByFirstCell(await fixtureWorksheet({ ocultarNomes: true }), '00000001');

      expect(cellFormats(row, [1, 5])).toEqual(['@', '0.0']);
    });

    it('renders Excel without student names when ocultarNomes is true', async () => {
      const texts = worksheetTexts(await fixtureWorksheet({ ocultarNomes: true }));

      expect(texts).toContain('00000001');
      expect(texts.filter((text) => /Ana Souza|Bruno Lima|Carla Santos/.test(text))).toEqual([]);
    });
  });
});
