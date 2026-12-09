import type { Worksheet } from 'exceljs';

export interface SheetRow {
  values: unknown[];
  text: (column: number) => string;
}

type CellMatch = readonly [column: number, text: string];

export const readRows = (sheet: Worksheet | undefined): SheetRow[] => {
  const rows: SheetRow[] = [];
  sheet?.eachRow((row) => {
    rows.push({
      values: (row.values as unknown[]).slice(1),
      text: (column) => row.getCell(column).text,
    });
  });
  return rows;
};

export const valuesOf = (row: SheetRow | undefined): unknown[] => row?.values ?? [];

export const rowStartingWith = (rows: SheetRow[], text: string): SheetRow | undefined =>
  rows.find((row) => row.text(1) === text);

export const rowsStartingWithAny = (rows: SheetRow[], texts: string[]): SheetRow[] =>
  rows.filter((row) => texts.includes(row.text(1)));

export const rowsWithCells = (rows: SheetRow[], cells: CellMatch[]): SheetRow[] =>
  rows.filter((row) => cells.every(([column, text]) => row.text(column) === text));

export const rowsContaining = (rows: SheetRow[], parts: CellMatch[]): SheetRow[] =>
  rows.filter((row) => parts.every(([column, text]) => row.text(column).includes(text)));

export const rowsWhereAnyValueIs = (rows: SheetRow[], value: unknown): SheetRow[] =>
  rows.filter((row) => row.values.includes(value));

export const rowsWhoseJsonIncludes = (rows: SheetRow[], text: string): SheetRow[] =>
  rows.filter((row) => JSON.stringify(row.values).includes(text));

export const lastValuesWithValue = (rows: SheetRow[], value: unknown): unknown[] =>
  valuesOf(rowsWhereAnyValueIs(rows, value).at(-1));
