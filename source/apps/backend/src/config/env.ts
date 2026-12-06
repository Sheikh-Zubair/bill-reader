import { resolve } from 'node:path';
import { z } from 'zod';

const PROVIDER_KEY_VAR = {
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  'google-genai': 'GOOGLE_API_KEY',
} as const;

const PLACEHOLDER = /^your-.*-here$/;

/** The only models the challenge allows the solution to call. */
export const ALLOWED_MODELS = {
  anthropic: ['claude-haiku-4-5'],
  openai: ['gpt-5-mini', 'gpt-4.1-mini'],
  'google-genai': [
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash',
    'gemini-3.1-flash-lite',
  ],
} as const;

const envSchema = z
  .object({
    MODEL_PROVIDER: z
      .enum(['anthropic', 'openai', 'google-genai'])
      .default('openai'),
    EXTRACTION_MODEL: z.string().min(1).optional(),
    ANSWER_MODEL: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
    GOOGLE_API_KEY: z.string().optional(),
    MODEL_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
    MODEL_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(3),
    AI_MODE: z.enum(['real', 'fake']).default('real'),
    PORT: z.coerce.number().int().positive().default(3000),
    CORS_ORIGINS: z.string().default('http://localhost:4200'),
    BATCH_ROOT: z.string().default('..'),
    MAX_UPLOAD_MB: z.coerce.number().positive().max(50).default(10),
    SESSION_TTL_MIN: z.coerce.number().int().positive().default(120),
    SESSION_MAX: z.coerce.number().int().positive().default(50),
  })
  .superRefine((e, ctx) => {
    const allowed: readonly string[] = ALLOWED_MODELS[e.MODEL_PROVIDER];
    for (const key of ['EXTRACTION_MODEL', 'ANSWER_MODEL'] as const) {
      const model = e[key];
      if (e.AI_MODE === 'real' && model && !allowed.includes(model)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${model} is not an allowed ${e.MODEL_PROVIDER} model (${allowed.join(', ')})`,
        });
      }
    }
  });

export type AppConfig = {
  provider: z.infer<typeof envSchema>['MODEL_PROVIDER'];
  extractionModel: string;
  answerModel: string;
  apiKey: string | null;
  aiConfigured: boolean;
  aiMode: 'real' | 'fake';
  modelTimeoutMs: number;
  maxConcurrency: number;
  port: number;
  corsOrigins: string[];
  batchRoot: string;
  maxUploadBytes: number;
  sessionTtlMs: number;
  sessionMax: number;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const e = envSchema.parse(env);
  const rawKey = e[PROVIDER_KEY_VAR[e.MODEL_PROVIDER]]?.trim();
  const apiKey = rawKey && !PLACEHOLDER.test(rawKey) ? rawKey : null;
  const defaultModel = ALLOWED_MODELS[e.MODEL_PROVIDER][0];
  return {
    provider: e.MODEL_PROVIDER,
    extractionModel: e.EXTRACTION_MODEL ?? defaultModel,
    answerModel: e.ANSWER_MODEL ?? defaultModel,
    apiKey,
    aiConfigured: e.AI_MODE === 'fake' || apiKey !== null,
    aiMode: e.AI_MODE,
    modelTimeoutMs: e.MODEL_TIMEOUT_MS,
    maxConcurrency: e.MODEL_MAX_CONCURRENCY,
    port: e.PORT,
    corsOrigins: e.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    batchRoot: resolve(e.BATCH_ROOT),
    maxUploadBytes: Math.round(e.MAX_UPLOAD_MB * 1024 * 1024),
    sessionTtlMs: e.SESSION_TTL_MIN * 60_000,
    sessionMax: e.SESSION_MAX,
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
