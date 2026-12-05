import { z } from 'zod';
import { billFactsSchema } from './bill-facts';

export const ERROR_CODES = [
  'INVALID_FILE_TYPE',
  'FILE_TOO_LARGE',
  'UNREADABLE_IMAGE',
  'NOT_A_BILL',
  'AI_NOT_CONFIGURED',
  'AI_AUTH_FAILED',
  'AI_RATE_LIMITED',
  'AI_TIMEOUT',
  'AI_BAD_OUTPUT',
  'SESSION_NOT_FOUND',
  'VALIDATION_FAILED',
  'INVALID_PATH',
  'BATCH_BUSY',
  'RATE_LIMITED',
  'NOT_FOUND',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const errorEnvelopeSchema = z.object({
  error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }),
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

export const healthSchema = z.object({
  status: z.literal('ok'),
  aiConfigured: z.boolean(),
  provider: z.string(),
  extractionModel: z.string(),
  answerModel: z.string(),
  maxUploadMb: z.number(),
});
export type Health = z.infer<typeof healthSchema>;

export const billSessionResponseSchema = z.object({
  sessionId: z.string().uuid(),
  imageSha256: z.string(),
  facts: billFactsSchema,
});
export type BillSessionResponse = z.infer<typeof billSessionResponseSchema>;

export const QUESTION_MAX_LENGTH = 500;
export const questionRequestSchema = z.object({
  question: z.string().trim().min(1).max(QUESTION_MAX_LENGTH),
});
export type QuestionRequest = z.infer<typeof questionRequestSchema>;

export const answerSchema = z.object({
  answer: z.string(),
  grounded: z.boolean(),
  usedTools: z.array(z.string()),
  isEstimate: z.boolean(),
});
export type Answer = z.infer<typeof answerSchema>;

const relPath = z.string().trim().min(1).max(260);
export const batchRunRequestSchema = z.object({
  billsDir: relPath,
  templatesDir: relPath,
  outDir: relPath.optional(),
  fresh: z.boolean().optional(),
});
export type BatchRunRequest = z.infer<typeof batchRunRequestSchema>;

export const BATCH_BILL_STATUSES = [
  'pending',
  'extracting',
  'answering',
  'done',
  'failed',
  'cached',
] as const;
export const batchBillSchema = z.object({
  billId: z.string(),
  status: z.enum(BATCH_BILL_STATUSES),
  answered: z.number().int().nonnegative(),
  error: z.enum(ERROR_CODES).nullable(),
});
export type BatchBill = z.infer<typeof batchBillSchema>;

export const batchRunSchema = z.object({
  id: z.string(),
  status: z.enum(['queued', 'running', 'completed', 'failed']),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  bills: z.array(batchBillSchema),
  questionsPerBill: z.number().int().nonnegative(),
  outputs: z
    .object({ level1Csv: z.string(), level2Csv: z.string() })
    .nullable(),
  error: errorEnvelopeSchema.shape.error.nullable(),
});
export type BatchRun = z.infer<typeof batchRunSchema>;

export const batchRunCreatedSchema = z.object({ runId: z.string() });
