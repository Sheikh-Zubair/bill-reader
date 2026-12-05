import { Inject, Injectable } from '@nestjs/common';
import type { BatchRun, BatchRunRequest } from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { ExtractionService } from '../extraction/extraction.service';
import { BrainService } from '../brain/brain.service';
import { BatchRunJob, type BatchPaths } from './batch.runner';
import { resolveWithin } from './path-guard';
import { ResultCache } from './result-cache';

const KEEP_RUNS = 5;

@Injectable()
export class BatchService {
  private readonly jobs = new Map<string, BatchRunJob>();
  readonly cache = new ResultCache();

  constructor(
    private readonly extraction: ExtractionService,
    private readonly brain: BrainService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  createJob(
    paths: BatchPaths,
    concurrency = this.config.maxConcurrency,
  ): BatchRunJob {
    if (!this.config.aiConfigured) throw new AppError('AI_NOT_CONFIGURED');
    if ([...this.jobs.values()].some((j) => !j.finished))
      throw new AppError('BATCH_BUSY');
    const job = new BatchRunJob(
      {
        extract: (image, opts) => this.extraction.extract(image, opts),
        answer: (facts, question, thread) =>
          this.brain.answer(facts, question, thread),
        forget: (thread) => this.brain.forget(thread),
      },
      this.cache,
      paths,
      concurrency,
    );
    this.jobs.set(job.id, job);
    for (const id of [...this.jobs.keys()].slice(
      0,
      Math.max(0, this.jobs.size - KEEP_RUNS),
    ))
      this.jobs.delete(id);
    return job;
  }

  /** API entry: folders are confined to BATCH_ROOT; the run continues in the background. */
  start(req: BatchRunRequest): string {
    const root = this.config.batchRoot;
    const job = this.createJob({
      billsDir: resolveWithin(root, req.billsDir),
      templatesDir: resolveWithin(root, req.templatesDir),
      outDir: resolveWithin(root, req.outDir ?? 'output', false),
      fresh: req.fresh ?? false,
    });
    void job.run();
    return job.id;
  }

  get(id: string): BatchRunJob {
    const job = this.jobs.get(id);
    if (!job) throw new AppError('NOT_FOUND', 'Batch run not found.');
    return job;
  }

  snapshot(id: string): BatchRun {
    return this.get(id).state;
  }
}
