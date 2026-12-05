import { createReadStream, existsSync } from 'node:fs';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Sse,
  StreamableFile,
} from '@nestjs/common';
import { concat, defer, map, of, type Observable } from 'rxjs';
import {
  batchRunRequestSchema,
  type BatchRun,
  type BatchRunRequest,
} from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { BatchService } from './batch.service';

const FILES = new Set(['level1.csv', 'level2.csv']);

type SseMessage = { type: string; data: unknown };

@Controller('batch-runs')
export class BatchController {
  constructor(private readonly batch: BatchService) {}

  @Post()
  @HttpCode(202)
  start(
    @Body(new ZodValidationPipe(batchRunRequestSchema)) body: BatchRunRequest,
  ): { runId: string } {
    return { runId: this.batch.start(body) };
  }

  @Get(':id')
  get(@Param('id', new ParseUUIDPipe()) id: string): BatchRun {
    return this.batch.snapshot(id);
  }

  /** Current state first, then live progress until the run finishes. */
  @Sse(':id/events')
  events(@Param('id', new ParseUUIDPipe()) id: string): Observable<SseMessage> {
    const job = this.batch.get(id);
    const snapshot = defer(() =>
      of<SseMessage>({ type: 'snapshot', data: job.state }),
    );
    if (job.finished) {
      const end: SseMessage =
        job.state.status === 'completed'
          ? { type: 'completed', data: job.state }
          : { type: 'failed', data: { error: job.state.error } };
      return concat(snapshot, of(end));
    }
    return concat(
      snapshot,
      job.events.pipe(map((e) => ({ type: e.type, data: e.data }))),
    );
  }

  @Get(':id/files/:name')
  file(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('name') name: string,
  ): StreamableFile {
    if (!FILES.has(name)) throw new AppError('NOT_FOUND');
    const outputs = this.batch.snapshot(id).outputs;
    const path =
      name === 'level1.csv' ? outputs?.level1Csv : outputs?.level2Csv;
    if (!path || !existsSync(path))
      throw new AppError('NOT_FOUND', 'The file is not ready yet.');
    return new StreamableFile(createReadStream(path), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="${name}"`,
    });
  }
}
