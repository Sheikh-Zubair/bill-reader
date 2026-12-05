import {
  errorEnvelopeSchema,
  answerSchema,
  batchRunCreatedSchema,
  batchRunSchema,
  billSessionResponseSchema,
  healthSchema,
  type Answer,
  type BatchRun,
  type BatchRunRequest,
  type BillSessionResponse,
  type ErrorCode,
  type Health,
} from '@bill-reader/contracts';
import type { ZodType } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  schema: ZodType<T> | null,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(
      'NETWORK',
      'Cannot reach the server. Is the backend running?',
      0,
    );
  }
  if (!res.ok) {
    const parsed = errorEnvelopeSchema.safeParse(
      await res.json().catch(() => null),
    );
    if (parsed.success)
      throw new ApiError(
        parsed.data.error.code,
        parsed.data.error.message,
        res.status,
      );
    throw new ApiError('INTERNAL', 'Unexpected server response.', res.status);
  }
  if (!schema) return undefined as T;
  const body = schema.safeParse(await res.json().catch(() => null));
  if (!body.success)
    throw new ApiError('INTERNAL', 'Unexpected server response.', res.status);
  return body.data;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export const api = {
  health: (): Promise<Health> => request('/health', healthSchema),
  uploadBill: (file: File): Promise<BillSessionResponse> => {
    const form = new FormData();
    form.append('file', file);
    return request('/bills', billSessionResponseSchema, {
      method: 'POST',
      body: form,
    });
  },
  deleteBill: (sessionId: string): Promise<void> =>
    request(`/bills/${encodeURIComponent(sessionId)}`, null, {
      method: 'DELETE',
    }),
  ask: (sessionId: string, question: string): Promise<Answer> =>
    request(
      `/bills/${encodeURIComponent(sessionId)}/questions`,
      answerSchema,
      jsonInit('POST', { question }),
    ),
  startBatch: (body: BatchRunRequest): Promise<{ runId: string }> =>
    request('/batch-runs', batchRunCreatedSchema, jsonInit('POST', body)),
  getBatch: (runId: string): Promise<BatchRun> =>
    request(`/batch-runs/${encodeURIComponent(runId)}`, batchRunSchema),
  batchEventsUrl: (runId: string) =>
    `/api/batch-runs/${encodeURIComponent(runId)}/events`,
  batchFileUrl: (runId: string, name: 'level1.csv' | 'level2.csv') =>
    `/api/batch-runs/${encodeURIComponent(runId)}/files/${name}`,
};
