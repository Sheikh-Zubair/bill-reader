import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppConfigModule } from './config/config.module';
import { AiModule } from './ai/ai.module';
import { BatchModule } from './batch/batch.module';
import { BatchService } from './batch/batch.service';
import { ExtractionService } from './extraction/extraction.service';
import { BrainService } from './brain/brain.service';
import { AppError } from './common/app-error';
import { runEval } from './eval/eval';

@Module({ imports: [AppConfigModule, AiModule, BatchModule] })
class CliModule {}

const print = (line: string) => process.stdout.write(`${line}\n`);

/** `generate` (contracts/cli.md) and `eval`. Returns the process exit code. */
export async function runCli(
  command: 'generate' | 'eval',
  argv: string[],
): Promise<number> {
  const app = await NestFactory.createApplicationContext(CliModule, {
    logger: ['warn', 'error'],
  });
  try {
    if (command === 'eval') {
      const { values } = parseArgs({
        args: argv,
        options: {
          bills: { type: 'string', default: '../docs/train/bills' },
          references: {
            type: 'string',
            default: 'apps/backend/test/fixtures/references',
          },
          answers: { type: 'boolean', default: false },
          out: { type: 'string', default: '.cache/eval-report.json' },
        },
      });
      const ok = await runEval(
        app.get(ExtractionService),
        app.get(BrainService),
        {
          billsDir: resolve(values.bills),
          referencesDir: resolve(values.references),
          answers: values.answers,
          out: resolve(values.out),
        },
        print,
      );
      return ok ? 0 : 1;
    }

    const { values } = parseArgs({
      args: argv,
      options: {
        bills: { type: 'string', default: '../docs/test/bills' },
        templates: { type: 'string', default: '../docs/test/csv' },
        out: { type: 'string', default: '../output' },
        fresh: { type: 'boolean', default: false },
        concurrency: { type: 'string' },
      },
    });
    const concurrency = values.concurrency
      ? Math.max(1, Math.min(16, Number(values.concurrency) || 1))
      : undefined;
    const job = app.get(BatchService).createJob(
      {
        billsDir: resolve(values.bills),
        templatesDir: resolve(values.templates),
        outDir: resolve(values.out),
        fresh: values.fresh,
      },
      concurrency,
    );
    job.log = print;
    const run = await job.run();
    if (run.status === 'failed') {
      print(`Failed: ${run.error?.message}`);
      return 2;
    }
    const failedBills = run.bills.filter((b) => b.status === 'failed').length;
    print(
      `\nBills: ${run.bills.length - failedBills} ok, ${failedBills} failed. Answers: ${run.bills.reduce((s, b) => s + b.answered, 0) - job.answerFailures} ok, ${job.answerFailures} failed.`,
    );
    print(`Wrote ${run.outputs?.level1Csv}\nWrote ${run.outputs?.level2Csv}`);
    return failedBills || job.answerFailures ? 1 : 0;
  } catch (err) {
    print(
      `Error: ${err instanceof AppError ? err.message : (err as Error).message}`,
    );
    return 2;
  } finally {
    await app.close();
  }
}
