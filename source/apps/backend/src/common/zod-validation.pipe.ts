import { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { AppError } from './app-error';

export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issue = result.error.issues[0];
      const where = issue?.path.join('.') || 'body';
      throw new AppError(
        'VALIDATION_FAILED',
        `Invalid ${where}: ${issue?.message ?? 'bad input'}`,
      );
    }
    return result.data;
  }
}
