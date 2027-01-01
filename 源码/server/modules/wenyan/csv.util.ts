export type CsvCell = string | number | boolean | null | undefined;
export type CsvRow = CsvCell[];

export interface CsvTable {
  title?: string;
  headers: string[];
  rows: CsvRow[];
}

export function csvEscape(value: CsvCell): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function tableToCsv(table: CsvTable): string {
  const lines: string[] = [];
  if (table.title) lines.push(csvEscape(table.title));
  lines.push(table.headers.map(csvEscape).join(','));
  for (const row of table.rows) {
    lines.push(row.map(csvEscape).join(','));
  }
  return lines.join('\r\n');
}

export function combineTables(tables: CsvTable[]): string {
  return tables.map((table: CsvTable) => tableToCsv(table)).join('\r\n\r\n');
}
