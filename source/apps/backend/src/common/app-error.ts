import { HttpStatus } from '@nestjs/common';
import type { ErrorCode } from '@bill-reader/contracts';

const STATUS: Record<ErrorCode, HttpStatus> = {
  INVALID_FILE_TYPE: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
  FILE_TOO_LARGE: HttpStatus.PAYLOAD_TOO_LARGE,
  UNREADABLE_IMAGE: HttpStatus.UNPROCESSABLE_ENTITY,
  NOT_A_BILL: HttpStatus.UNPROCESSABLE_ENTITY,
  AI_NOT_CONFIGURED: HttpStatus.SERVICE_UNAVAILABLE,
  AI_AUTH_FAILED: HttpStatus.BAD_GATEWAY,
  AI_RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  AI_TIMEOUT: HttpStatus.GATEWAY_TIMEOUT,
  AI_BAD_OUTPUT: HttpStatus.BAD_GATEWAY,
  SESSION_NOT_FOUND: HttpStatus.NOT_FOUND,
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  INVALID_PATH: HttpStatus.BAD_REQUEST,
  BATCH_BUSY: HttpStatus.CONFLICT,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  INTERNAL: HttpStatus.INTERNAL_SERVER_ERROR,
};

const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  INVALID_FILE_TYPE: 'Only PNG or JPEG bill images are accepted.',
  FILE_TOO_LARGE: 'The file is too large.',
  UNREADABLE_IMAGE: 'The image could not be read. Try a clearer photo or scan.',
  NOT_A_BILL: 'This does not look like a K-Electric, LESCO or IESCO bill.',
  AI_NOT_CONFIGURED:
    'The AI service is not configured. Set the provider and API key in .env (see README).',
  AI_AUTH_FAILED: 'The AI service rejected the API key. Check the key in .env.',
  AI_RATE_LIMITED:
    'The AI service is busy (rate limit). Please try again shortly.',
  AI_TIMEOUT: 'The AI model took too long to respond. Please try again.',
  AI_BAD_OUTPUT:
    'The AI model returned an unusable response. Please try again.',
  SESSION_NOT_FOUND:
    'This bill is no longer available. Please upload it again.',
  VALIDATION_FAILED: 'The request is invalid.',
  INVALID_PATH: 'The folder is outside the allowed location or does not exist.',
  BATCH_BUSY: 'A batch run is already in progress.',
  RATE_LIMITED: 'Too many requests. Please slow down.',
  NOT_FOUND: 'Not found.',
  INTERNAL: 'Something went wrong. Please try again.',
};

/** Error with a public code; `message` is safe to show to users. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string = DEFAULT_MESSAGE[code],
  ) {
    super(message);
    this.name = 'AppError';
  }

  get status(): HttpStatus {
    return STATUS[this.code];
  }

  static defaultMessage(code: ErrorCode): string {
    return DEFAULT_MESSAGE[code];
  }
}
