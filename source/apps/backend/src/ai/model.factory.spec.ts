import { loadConfig } from '../config/env';
import { createChatModel, toAiError } from './model.factory';

describe('createChatModel', () => {
  it('throws AI_NOT_CONFIGURED without a key', async () => {
    const config = loadConfig({ MODEL_PROVIDER: 'anthropic' });
    await expect(createChatModel(config, 'answer')).rejects.toMatchObject({
      code: 'AI_NOT_CONFIGURED',
    });
  });

  it('treats placeholder keys as missing', () => {
    const config = loadConfig({
      MODEL_PROVIDER: 'anthropic',
      ANTHROPIC_API_KEY: 'your-anthropic-api-key-here',
    });
    expect(config.apiKey).toBeNull();
    expect(config.aiConfigured).toBe(false);
  });

  it('fake mode counts as configured', () => {
    expect(loadConfig({ AI_MODE: 'fake' }).aiConfigured).toBe(true);
  });
});

describe('allowed models', () => {
  it.each([
    ['openai', 'gpt-5-mini'],
    ['anthropic', 'claude-haiku-4-5'],
    ['google-genai', 'gemini-3.5-flash'],
  ])('defaults %s to %s', (provider, model) => {
    const config = loadConfig({ MODEL_PROVIDER: provider });
    expect([config.extractionModel, config.answerModel]).toEqual([
      model,
      model,
    ]);
  });

  it.each([
    ['openai', 'gpt-5'],
    ['anthropic', 'claude-sonnet-4-5'],
    ['google-genai', 'gemini-2.5-pro'],
    ['openai', 'claude-haiku-4-5'],
  ])('rejects %s model %s', (provider, model) => {
    expect(() =>
      loadConfig({ MODEL_PROVIDER: provider, EXTRACTION_MODEL: model }),
    ).toThrow(/not an allowed/);
  });
});

describe('toAiError', () => {
  it.each([
    [{ status: 401, message: 'invalid x-api-key' }, 'AI_AUTH_FAILED'],
    [{ status: 429, message: 'Too many requests' }, 'AI_RATE_LIMITED'],
    [{ message: 'RESOURCE_EXHAUSTED: quota' }, 'AI_RATE_LIMITED'],
    [
      {
        name: 'TimeoutError',
        message: 'The operation was aborted due to timeout',
      },
      'AI_TIMEOUT',
    ],
    [{ name: 'AbortError', message: 'Aborted' }, 'AI_TIMEOUT'],
    [new Error('Failed to parse structured output'), 'AI_BAD_OUTPUT'],
  ])('maps %o to %s', (err, code) => {
    expect(toAiError(err).code).toBe(code);
  });
});
