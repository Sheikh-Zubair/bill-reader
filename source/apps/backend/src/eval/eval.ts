import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import type { Level1 } from '@bill-reader/contracts';
import { redactPii } from '../common/pii-guard';
import type { ExtractionService } from '../extraction/extraction.service';
import type { BrainService } from '../brain/brain.service';
import { compareLevel1, type FieldResult } from './compare';

type Reference = {
  billId: string;
  level1: Level1;
  uncertain: string[];
  answers: {
    question: string;
    mustInclude?: string[];
    mustIncludeAny?: string[];
  }[];
};

type BillReport = {
  billId: string;
  ms: number;
  error?: string;
  fields?: FieldResult;
  piiHits?: number;
  flagged?: string[];
  answers?: {
    question: string;
    ok: boolean;
    ms: number;
    grounded: boolean;
    answer: string;
  }[];
};

const p95 = (xs: number[]) =>
  xs.length
    ? [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1]
    : 0;

/** Real-model accuracy check against hand-verified training references (SC-001 … SC-005, SC-007). */
export async function runEval(
  extraction: ExtractionService,
  brain: BrainService,
  opts: {
    billsDir: string;
    referencesDir: string;
    answers: boolean;
    out: string;
  },
  log: (line: string) => void,
): Promise<boolean> {
  const refs = readdirSync(opts.referencesDir)
    .filter((f) => f.endsWith('.json'))
    .map(
      (f) =>
        JSON.parse(
          readFileSync(join(opts.referencesDir, f), 'utf8'),
        ) as Reference,
    );
  const reports: BillReport[] = [];

  for (const ref of refs) {
    const file = ['png', 'jpg', 'jpeg']
      .map((e) => join(opts.billsDir, `${ref.billId}.${e}`))
      .find(existsSync);
    if (!file) {
      log(`${ref.billId}: image not found, skipped`);
      continue;
    }
    const started = Date.now();
    try {
      const facts = await extraction.extract(readFileSync(file), {
        billId: ref.billId,
        fileName: file,
      });
      const report: BillReport = {
        billId: ref.billId,
        ms: Date.now() - started,
        fields: compareLevel1(facts.level1, ref.level1, ref.uncertain),
        piiHits: redactPii(JSON.stringify(facts)).redactions,
        flagged: facts.validation.flaggedFields,
      };
      if (opts.answers) {
        report.answers = [];
        for (const [i, q] of ref.answers.entries()) {
          const t0 = Date.now();
          const thread = `eval-${ref.billId}-${i}`;
          const a = await brain.answer(facts, q.question, thread);
          await brain.forget(thread);
          const text = a.answer.toLowerCase();
          const ok =
            (q.mustInclude ?? []).every((s) =>
              text.includes(s.toLowerCase()),
            ) &&
            (!q.mustIncludeAny ||
              q.mustIncludeAny.some((s) => text.includes(s.toLowerCase())));
          report.answers.push({
            question: q.question,
            ok,
            ms: Date.now() - t0,
            grounded: a.grounded,
            answer: a.answer,
          });
        }
      }
      const f = report.fields!;
      log(
        `${ref.billId}: ${f.correct.length} correct, ${f.mismatches.length} wrong, ${f.missing.length} missing, ${f.invented.length} invented, ${f.uncertainSkipped.length} unverified, ${report.ms} ms`,
      );
      for (const m of f.mismatches)
        log(
          `  ${m.field}: expected ${JSON.stringify(m.expected)} got ${JSON.stringify(m.actual)}`,
        );
      for (const k of f.invented) log(`  ${k}: invented value`);
      for (const a of report.answers ?? [])
        log(`  [${a.ok ? 'ok' : 'FAIL'}] ${a.question} -> ${a.answer}`);
      reports.push(report);
    } catch (err) {
      reports.push({
        billId: ref.billId,
        ms: Date.now() - started,
        error: (err as Error).message,
      });
      log(`${ref.billId}: ERROR ${(err as Error).message}`);
    }
  }

  const compared = reports.flatMap((r) => (r.fields ? [r.fields] : []));
  const total = compared.reduce(
    (s, f) =>
      s +
      f.correct.length +
      f.mismatches.length +
      f.missing.length +
      f.invented.length,
    0,
  );
  const correct = compared.reduce((s, f) => s + f.correct.length, 0);
  const invented = compared.reduce((s, f) => s + f.invented.length, 0);
  const pii = reports.reduce((s, r) => s + (r.piiHits ?? 0), 0);
  const answers = reports.flatMap((r) => r.answers ?? []);
  const summary = {
    fieldAccuracy: total ? Math.round((correct / total) * 1000) / 10 : 0,
    inventedValues: invented,
    piiHits: pii,
    errors: reports.filter((r) => r.error).length,
    answerChecks: `${answers.filter((a) => a.ok).length}/${answers.length}`,
    extractionP95Ms: p95(reports.map((r) => r.ms)),
    answerP95Ms: p95(answers.map((a) => a.ms)),
  };
  mkdirSync(resolve(opts.out, '..'), { recursive: true });
  writeFileSync(opts.out, JSON.stringify({ summary, reports }, null, 2));
  log(`\nSummary: ${JSON.stringify(summary)}\nReport: ${opts.out}`);
  return (
    summary.fieldAccuracy >= 95 &&
    invented === 0 &&
    pii === 0 &&
    summary.errors === 0 &&
    answers.every((a) => a.ok)
  );
}
