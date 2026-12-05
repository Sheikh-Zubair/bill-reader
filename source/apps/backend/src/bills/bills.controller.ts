import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import {
  questionRequestSchema,
  type Answer,
  type BillSessionResponse,
  type QuestionRequest,
} from '@bill-reader/contracts';
import { AppError } from '../common/app-error';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { ExtractionService } from '../extraction/extraction.service';
import { BrainService } from '../brain/brain.service';
import { SessionStore } from './session.store';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg']);
// Hard ceiling for multer; the configured limit is enforced in the handler.
const MULTER_MAX_BYTES = 50 * 1024 * 1024;

@Controller('bills')
export class BillsController {
  constructor(
    private readonly extraction: ExtractionService,
    private readonly brain: BrainService,
    private readonly sessions: SessionStore,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MULTER_MAX_BYTES, files: 1 },
    }),
  )
  async upload(
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<BillSessionResponse> {
    if (!file)
      throw new AppError(
        'VALIDATION_FAILED',
        'Attach a bill image in the "file" field.',
      );
    if (!ALLOWED_MIME.has(file.mimetype))
      throw new AppError('INVALID_FILE_TYPE');
    if (file.size > this.config.maxUploadBytes) {
      throw new AppError(
        'FILE_TOO_LARGE',
        `The file is too large. The limit is ${this.limitMb()} MB.`,
      );
    }
    const id = this.sessions.newId();
    const facts = await this.extraction.extract(file.buffer, {
      billId: id,
      fileName: file.originalname,
    });
    this.sessions.save(id, facts);
    return { sessionId: id, imageSha256: facts.imageSha256, facts };
  }

  @Get(':id')
  get(@Param('id', new ParseUUIDPipe()) id: string): BillSessionResponse {
    const { facts } = this.sessions.get(id);
    return { sessionId: id, imageSha256: facts.imageSha256, facts };
  }

  @Post(':id/questions')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async ask(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(questionRequestSchema)) body: QuestionRequest,
  ): Promise<Answer> {
    const session = this.sessions.get(id);
    return this.brain.answer(session.facts, body.question, session.threadId);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    try {
      await this.brain.forget(this.sessions.get(id).threadId);
    } catch {
      // Already gone; deleting is idempotent.
    }
    this.sessions.delete(id);
  }

  private limitMb(): number {
    return Math.round(this.config.maxUploadBytes / 1024 / 1024);
  }
}
