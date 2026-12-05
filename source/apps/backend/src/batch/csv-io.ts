import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';

export type CsvTable = { columns: string[]; rows: Record<string, string>[] };

export function readCsv(path: string): CsvTable {
  let columns: string[] = [];
  const rows = parse(readFileSync(path), {
    bom: true,
    columns: (header: string[]) => (columns = header.map((h) => h.trim())),
    skip_empty_lines: true,
  }) as Record<string, string>[];
  return { columns, rows };
}

export function toCsv(table: CsvTable): string {
  return stringify(table.rows, {
    header: true,
    columns: table.columns,
    record_delimiter: 'unix',
  });
}

/** Writes via a temp file + rename so an interrupted run never leaves a half-written CSV. */
export function writeCsvAtomic(path: string, table: CsvTable): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, toCsv(table), 'utf8');
  renameSync(tmp, path);
}
