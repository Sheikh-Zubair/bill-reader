import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { level1Schema, type BillFacts } from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { factsFor } from '../../test/helpers';
import { BatchRunJob, type BatchDeps } from './batch.runner';
import { readCsv } from './csv-io';
import { ResultCache } from './result-cache';

function setup(level1Rows: string[], level2Rows: string[], images: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'batch-'));
  const bills = join(dir, 'bills');
  const templates = join(dir, 'csv');
  mkdirSync(bills);
  mkdirSync(templates);
  for (const name of images)
    writeFileSync(join(bills, name), `image-bytes-${name}`);
  writeFileSync(
    join(templates, 'level1.csv'),
    ['bill_id,json', ...level1Rows].join('\n'),
  );
  writeFileSync(
    join(templates, 'level2.csv'),
    ['bill_id,question_id,question,answer', ...level2Rows].join('\n'),
  );
  return {
    dir,
    paths: {
      billsDir: bills,
      templatesDir: templates,
      outDir: join(dir, 'out'),
      fresh: false,
    },
  };
}

function fakeDeps(overrides: Partial<BatchDeps> = {}) {
  const calls = { extract: 0, answer: 0, forget: 0 };
  const facts: BillFacts = factsFor('KESC_0008', 'KE');
  const deps: BatchDeps = {
    extract: async (_img, opts) => {
      calls.extract++;
      if (opts.billId === 'BAD') throw new AppError('NOT_A_BILL');
      return { ...facts, billId: opts.billId };
    },
    answer: async (_f, q) => {
      calls.answer++;
      return { answer: `Answer to "${q}", with commas, and a\nnew line.` };
    },
    forget: async () => {
      calls.forget++;
    },
    ...overrides,
  };
  return { deps, calls };
}

const L1 = ['A,', 'BAD,', 'MISSING,'];
const L2 = [
  'A,Q1,"How much, in total?",',
  'A,Q2,Second?,',
  'BAD,Q1,"How much, in total?",',
  'MISSING,Q1,"How much, in total?",',
];

describe('BatchRunJob', () => {
  it('fills every cell, keeps row order and reports failures', async () => {
    const { dir, paths } = setup(L1, L2, ['A.png', 'BAD.jpg', 'EXTRA.png']);
    const { deps, calls } = fakeDeps();
    const job = new BatchRunJob(
      deps,
      new ResultCache(join(dir, '.cache')),
      paths,
      2,
    );
    const logs: string[] = [];
    job.log = (l) => logs.push(l);
    const run = await job.run();

    expect(run.status).toBe('completed');
    expect(run.bills.map((b) => [b.billId, b.status, b.error])).toEqual([
      ['A', 'done', null],
      ['BAD', 'failed', 'NOT_A_BILL'],
      ['MISSING', 'failed', 'INVALID_PATH'],
    ]);
    expect(logs.join('\n')).toMatch(/EXTRA\.png is not in the templates/);

    const l1 = readCsv(join(paths.outDir, 'level1.csv'));
    expect(l1.rows.map((r) => r['bill_id'])).toEqual(['A', 'BAD', 'MISSING']);
    for (const row of l1.rows)
      expect(() => level1Schema.parse(JSON.parse(row['json']))).not.toThrow();
    expect(JSON.parse(l1.rows[1]['json']).provider).toBeNull();

    const l2 = readCsv(join(paths.outDir, 'level2.csv'));
    expect(
      l2.rows.map((r) => [r['bill_id'], r['question_id'], r['question']]),
    ).toEqual([
      ['A', 'Q1', 'How much, in total?'],
      ['A', 'Q2', 'Second?'],
      ['BAD', 'Q1', 'How much, in total?'],
      ['MISSING', 'Q1', 'How much, in total?'],
    ]);
    expect(l2.rows.every((r) => r['answer'].length > 0)).toBe(true);
    expect(l2.rows[2]['answer']).toMatch(/could not be read/);
    expect(l2.rows[3]['answer']).toMatch(/image not found/);
    expect(calls).toEqual({ extract: 2, answer: 2, forget: 2 });
  });

  it('resumes from the cache and recomputes with fresh', async () => {
    const { dir, paths } = setup(['A,'], ['A,Q1,Q?,'], ['A.png']);
    const cache = new ResultCache(join(dir, '.cache'));
    const first = fakeDeps();
    await new BatchRunJob(first.deps, cache, paths, 1).run();
    const second = fakeDeps();
    const run = await new BatchRunJob(second.deps, cache, paths, 1).run();
    expect(run.bills[0].status).toBe('done');
    expect(second.calls).toEqual({ extract: 0, answer: 0, forget: 0 });
    const third = fakeDeps();
    await new BatchRunJob(
      third.deps,
      cache,
      { ...paths, fresh: true },
      1,
    ).run();
    expect(third.calls.extract).toBe(1);
  });

  it('writes a fallback answer when the AI fails for one question and does not cache it', async () => {
    const { dir, paths } = setup(['A,'], ['A,Q1,Q?,'], ['A.png']);
    const cache = new ResultCache(join(dir, '.cache'));
    const { deps } = fakeDeps({
      answer: async () => {
        throw new AppError('AI_TIMEOUT');
      },
    });
    const job = new BatchRunJob(deps, cache, paths, 1);
    await job.run();
    expect(job.answerFailures).toBe(1);
    expect(readCsv(join(paths.outDir, 'level2.csv')).rows[0]['answer']).toMatch(
      /AI_TIMEOUT/,
    );
    expect(cache.getAnswer('x', 'Q1', 'Q?')).toBeNull();
  });

  it('fails the run when a template is missing or malformed', async () => {
    const { dir, paths } = setup(['A,'], ['A,Q1,Q?,'], ['A.png']);
    writeFileSync(
      join(paths.templatesDir, 'level2.csv'),
      'bill_id,question\nA,Q?\n',
    );
    const run = await new BatchRunJob(
      fakeDeps().deps,
      new ResultCache(join(dir, '.c')),
      paths,
      1,
    ).run();
    expect(run.status).toBe('failed');
    expect(run.error?.message).toMatch(/missing column/);
  });

  it('emits progress events and completes the stream', async () => {
    const { dir, paths } = setup(['A,'], ['A,Q1,Q?,'], ['A.png']);
    const job = new BatchRunJob(
      fakeDeps().deps,
      new ResultCache(join(dir, '.c')),
      paths,
      1,
    );
    const types: string[] = [];
    let completed = false;
    job.events.subscribe({
      next: (e) => types.push(e.type),
      complete: () => (completed = true),
    });
    await job.run();
    expect(types).toContain('progress');
    expect(types.at(-1)).toBe('completed');
    expect(completed).toBe(true);
  });
});
