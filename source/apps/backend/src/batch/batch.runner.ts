import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { Subject } from 'rxjs';
import {
  emptyLevel1,
  serializeLevel1,
  type BatchBill,
  type BatchRun,
  type BillFacts,
  type ErrorCode,
} from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { sha256 } from '../extraction/image-prep';
import { readCsv, writeCsvAtomic, type CsvTable } from './csv-io';
import { createLimiter } from './limiter';
import type { ResultCache } from './result-cache';

export type BatchDeps = {
  extract(
    image: Buffer,
    opts: { billId: string; fileName: string },
  ): Promise<BillFacts>;
  answer(
    facts: BillFacts,
    question: string,
    threadId: string,
  ): Promise<{ answer: string }>;
  forget(threadId: string): Promise<void>;
};

export type BatchPaths = {
  billsDir: string;
  templatesDir: string;
  outDir: string;
  fresh: boolean;
};

export type BatchEvent =
  | { type: 'progress'; data: BatchBill }
  | { type: 'completed'; data: BatchRun }
  | { type: 'failed'; data: { error: { code: ErrorCode; message: string } } };

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg']);
const LEVEL1_COLUMNS = ['bill_id', 'json'];
const LEVEL2_COLUMNS = ['bill_id', 'question_id', 'question', 'answer'];

function unreadableAnswer(billId: string, reason: string): string {
  return `The bill ${billId} could not be read (${reason}), so this question cannot be answered from it.`;
}

function requireColumns(table: CsvTable, needed: string[], file: string): void {
  const missing = needed.filter((c) => !table.columns.includes(c));
  if (missing.length)
    throw new AppError(
      'VALIDATION_FAILED',
      `${file} is missing column(s): ${missing.join(', ')}`,
    );
}

/** One batch run over a folder of bills and the two CSV templates. */
export class BatchRunJob {
  readonly id = randomUUID();
  readonly events = new Subject<BatchEvent>();
  readonly state: BatchRun;
  answerFailures = 0;
  log: (line: string) => void = () => undefined;

  constructor(
    private readonly deps: BatchDeps,
    private readonly cache: ResultCache,
    private readonly paths: BatchPaths,
    private readonly concurrency: number,
  ) {
    this.state = {
      id: this.id,
      status: 'queued',
      startedAt: new Date().toISOString(),
      finishedAt: null,
      bills: [],
      questionsPerBill: 0,
      outputs: null,
      error: null,
    };
  }

  get finished(): boolean {
    return this.state.status === 'completed' || this.state.status === 'failed';
  }

  async run(): Promise<BatchRun> {
    this.state.status = 'running';
    try {
      await this.execute();
      this.state.status = 'completed';
      this.state.finishedAt = new Date().toISOString();
      this.events.next({ type: 'completed', data: this.state });
    } catch (err) {
      const e = err instanceof AppError ? err : new AppError('INTERNAL');
      this.state.status = 'failed';
      this.state.finishedAt = new Date().toISOString();
      this.state.error = { code: e.code, message: e.message };
      this.events.next({ type: 'failed', data: { error: this.state.error } });
    }
    this.events.complete();
    return this.state;
  }

  private update(bill: BatchBill, patch: Partial<BatchBill>): void {
    Object.assign(bill, patch);
    this.events.next({ type: 'progress', data: { ...bill } });
    if (patch.status)
      this.log(
        `${bill.billId}: ${bill.status}${bill.error ? ` (${bill.error})` : ''}`,
      );
  }

  private async execute(): Promise<void> {
    const { billsDir, templatesDir, outDir, fresh } = this.paths;
    const l1Path = join(templatesDir, 'level1.csv');
    const l2Path = join(templatesDir, 'level2.csv');
    if (!existsSync(l1Path) || !existsSync(l2Path)) {
      throw new AppError(
        'INVALID_PATH',
        'Templates folder must contain level1.csv and level2.csv.',
      );
    }
    const level1 = readCsv(l1Path);
    const level2 = readCsv(l2Path);
    requireColumns(level1, LEVEL1_COLUMNS, 'level1.csv');
    requireColumns(level2, LEVEL2_COLUMNS, 'level2.csv');
    if (fresh) this.cache.clear();

    const images = new Map<string, string>();
    for (const file of readdirSync(billsDir)) {
      if (IMAGE_EXT.has(extname(file).toLowerCase()))
        images.set(file.slice(0, -extname(file).length), file);
    }
    const billIds = [
      ...new Set([...level1.rows, ...level2.rows].map((r) => r['bill_id'])),
    ];
    for (const id of images.keys())
      if (!billIds.includes(id))
        this.log(`warning: ${images.get(id)} is not in the templates; skipped`);

    const questionsByBill = new Map<string, Record<string, string>[]>();
    for (const row of level2.rows)
      questionsByBill.set(row['bill_id'], [
        ...(questionsByBill.get(row['bill_id']) ?? []),
        row,
      ]);
    this.state.questionsPerBill = Math.max(
      0,
      ...[...questionsByBill.values()].map((q) => q.length),
    );
    this.state.bills = billIds.map((billId) => ({
      billId,
      status: 'pending',
      answered: 0,
      error: null,
    }));

    const limit = createLimiter(this.concurrency);
    const factsByBill = new Map<string, BillFacts | null>();

    await Promise.all(
      this.state.bills.map(async (bill) => {
        const file = images.get(bill.billId);
        const questions = questionsByBill.get(bill.billId) ?? [];
        let facts: BillFacts | null = null;
        let reason = 'image not found';
        let sha = '';
        if (file) {
          const buffer = readFileSync(join(billsDir, file));
          sha = sha256(buffer);
          facts = this.cache.getFacts(sha);
          if (facts) {
            this.update(bill, { status: 'cached' });
          } else {
            this.update(bill, { status: 'extracting' });
            try {
              facts = await limit(() =>
                this.deps.extract(buffer, {
                  billId: bill.billId,
                  fileName: file,
                }),
              );
              this.cache.setFacts(sha, facts);
            } catch (err) {
              const e =
                err instanceof AppError ? err : new AppError('INTERNAL');
              reason = e.message.replace(/\.$/, '');
              this.update(bill, { error: e.code });
            }
          }
        } else {
          this.update(bill, { error: 'INVALID_PATH' });
        }
        factsByBill.set(bill.billId, facts);

        if (!facts) {
          for (const row of questions)
            row['answer'] = unreadableAnswer(bill.billId, reason);
          this.update(bill, { status: 'failed', answered: questions.length });
          return;
        }
        this.update(bill, { status: 'answering' });
        await Promise.all(
          questions.map(async (row) => {
            const question = row['question'];
            const qid = row['question_id'];
            let answer = this.cache.getAnswer(sha, qid, question);
            if (!answer) {
              const thread = `batch-${this.id}-${bill.billId}-${qid}`;
              try {
                answer = (
                  await limit(() => this.deps.answer(facts!, question, thread))
                ).answer;
                this.cache.setAnswer(sha, qid, question, answer);
              } catch (err) {
                const code = err instanceof AppError ? err.code : 'INTERNAL';
                this.answerFailures++;
                answer = `This question could not be answered because the AI service failed (${code}). Re-run the batch to retry.`;
              } finally {
                await this.deps.forget(thread);
              }
            }
            row['answer'] = answer;
            this.update(bill, { answered: bill.answered + 1 });
          }),
        );
        this.update(bill, { status: 'done' });
      }),
    );

    for (const row of level1.rows) {
      row['json'] = serializeLevel1(
        factsByBill.get(row['bill_id'])?.level1 ?? emptyLevel1(),
      );
    }
    const level1Csv = join(outDir, 'level1.csv');
    const level2Csv = join(outDir, 'level2.csv');
    writeCsvAtomic(level1Csv, level1);
    writeCsvAtomic(level2Csv, level2);
    this.state.outputs = { level1Csv, level2Csv };
  }
}
