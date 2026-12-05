import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ErrorCode, ErrorEnvelope } from '@bill-reader/contracts';
import { AppError } from './app-error';

const HTTP_TO_CODE: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_FAILED',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'FILE_TOO_LARGE',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'INVALID_FILE_TYPE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
};

/** Maps every error to `{ error: { code, message } }` without leaking internals. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = toEnvelope(exception);
    if (status >= 500) {
      // Name + code only; messages from libraries may contain request data.
      this.logger.error(
        `${body.error.code} (${(exception as Error)?.name ?? 'unknown'})`,
      );
    }
    if (res.headersSent) return;
    res.status(status).json(body);
  }
}

export function toEnvelope(exception: unknown): {
  status: number;
  body: ErrorEnvelope;
} {
  if (exception instanceof AppError) {
    return {
      status: exception.status,
      body: { error: { code: exception.code, message: exception.message } },
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const code =
      HTTP_TO_CODE[status] ??
      (status >= 500 ? 'INTERNAL' : 'VALIDATION_FAILED');
    return {
      status,
      body: { error: { code, message: AppError.defaultMessage(code) } },
    };
  }
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    body: {
      error: { code: 'INTERNAL', message: AppError.defaultMessage('INTERNAL') },
    },
  };
}
