import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Table {
  headers: string[];
  rows: string[][];
}

/** Local date (not UTC), so the name matches "today" on the machine running the test. */
export function statementFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `self_statement_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}

export function toCsv({ headers, rows }: Table): string {
  const cell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  return [headers, ...rows].map((row) => row.map(cell).join(',')).join('\n') + '\n';
}

export function saveStatement(table: Table, dir = 'output'): string {
  if (table.rows.length === 0) throw new Error('The statement is empty: nothing to export.');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, statementFileName());
  writeFileSync(path, toCsv(table), 'utf8');
  return path;
}
