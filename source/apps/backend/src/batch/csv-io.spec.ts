import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { emptyLevel1, serializeLevel1 } from '@bill-reader/contracts';
import { readCsv, writeCsvAtomic } from './csv-io';

describe('csv io', () => {
  const dir = mkdtempSync(join(tmpdir(), 'csv-'));

  it('round-trips the level2 template keeping columns, order and question text', () => {
    const src = join(dir, 'level2.csv');
    writeFileSync(
      src,
      '\uFEFFbill_id,question_id,question,answer\r\n' +
        'IESCO_0002,Q1,Is this a net-metered (solar) connection or a standard connection? How did you tell?,\r\n' +
        'IESCO_0002,Q3,"How much fuel adjustment am I being charged (shown as FPA or FCA on the bill), and for which month?",\r\n',
    );
    const table = readCsv(src);
    expect(table.columns).toEqual([
      'bill_id',
      'question_id',
      'question',
      'answer',
    ]);
    table.rows[0].answer =
      'Standard connection: no "net metering" text,\nno export meter.';
    table.rows[1].answer = 'PKR 267, for June 2026.';
    const out = join(dir, 'out', 'level2.csv');
    writeCsvAtomic(out, table);
    const back = readCsv(out);
    expect(back.columns).toEqual(table.columns);
    expect(back.rows).toEqual(table.rows);
    expect(readFileSync(out, 'utf8').charCodeAt(0)).not.toBe(0xfeff);
    expect(readdirSync(join(dir, 'out'))).toEqual(['level2.csv']);
  });

  it('writes single-line JSON with doubled quotes', () => {
    const out = join(dir, 'level1.csv');
    const json = serializeLevel1({
      ...emptyLevel1(),
      provider: 'KE',
      tariff: 'A1-R',
    });
    writeCsvAtomic(out, {
      columns: ['bill_id', 'json'],
      rows: [{ bill_id: 'KESC_0008', json }],
    });
    const text = readFileSync(out, 'utf8');
    expect(text.split('\n')[1]).toMatch(
      /^KESC_0008,"\{""provider"":""KE"",""tariff"":""A1-R"",/,
    );
    expect(JSON.parse(readCsv(out).rows[0].json)).toMatchObject({
      provider: 'KE',
    });
  });
});
