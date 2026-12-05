import { Workbook, type Row, type Worksheet } from 'exceljs';
import type { ReportDocument } from '@/report-files/domain/report-document';
import { ExceljsReportRenderer } from '@/report-files/infrastructure/xlsx/exceljs-report-renderer';

export const renderReportWorksheet = async (
  document: ReportDocument,
  sheetName: string,
): Promise<Worksheet> => {
  const workbook = new Workbook();
  const content = await new ExceljsReportRenderer().render(document);
  await workbook.xlsx.load(Uint8Array.from(content).buffer);
  return workbook.getWorksheet(sheetName)!;
};

const worksheetRows = (sheet: Worksheet): Row[] => sheet.getRows(1, sheet.rowCount) ?? [];

export const findRowByFirstCell = (sheet: Worksheet, value: string): Row | undefined =>
  worksheetRows(sheet).find((row) => row.getCell(1).value === value);

export const cellValues = (row: Row | undefined, columns: number[]) =>
  columns.map((column) => row?.getCell(column).value);

export const cellFormats = (row: Row | undefined, columns: number[]) =>
  columns.map((column) => row?.getCell(column).numFmt);

export const worksheetTexts = (sheet: Worksheet): string[] =>
  worksheetRows(sheet).flatMap((row) =>
    Array.from({ length: row.cellCount }, (_, index) => row.getCell(index + 1).text),
  );
