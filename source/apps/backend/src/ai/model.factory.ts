import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { initChatModel } from 'langchain';
import type { AppConfig } from '../config/env';
import { AppError } from '../common/app-error';

export type ModelKind = 'extraction' | 'answer';

export async function createChatModel(config: AppConfig, kind: ModelKind): Promise<BaseChatModel> {
  if (!config.apiKey) throw new AppError('AI_NOT_CONFIGURED');
  const model = kind === 'extraction' ? config.extractionModel : config.answerModel;
  const chat = await initChatModel(model, {
    modelProvider: config.provider,
    apiKey: config.apiKey,
    temperature: 0,
    maxRetries: 2,
    maxConcurrency: config.maxConcurrency,
    // Anthropic requires an explicit output cap; generous enough for a full transcription.
    maxTokens: kind === 'extraction' ? 8192 : 2048,
  });
  return chat as unknown as BaseChatModel;
}

/** Translates provider/network failures into public error codes. */
export function toAiError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const e = err as { status?: number; name?: string; message?: string; code?: string; lc_error_code?: string };
  const status = e?.status;
  const text = `${e?.name ?? ''} ${e?.code ?? ''} ${e?.lc_error_code ?? ''} ${e?.message ?? ''}`.toLowerCase();
  if (status === 401 || status === 403 || /auth|api key|permission/.test(text)) {
    return new AppError('AI_AUTH_FAILED');
  }
  if (status === 429 || /rate.?limit|quota|resource_exhausted/.test(text)) {
    return new AppError('AI_RATE_LIMITED');
  }
  if (/timeout|timed out|aborterror|abort/.test(text)) return new AppError('AI_TIMEOUT');
  return new AppError('AI_BAD_OUTPUT');
}
