import { Global, Module } from '@nestjs/common';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { APP_CONFIG, type AppConfig } from '../config/env';
import { createChatModel } from './model.factory';
import { LlmVisionReader, VISION_READER } from './vision-reader';
import { FakeVisionReader, ScriptedAnswerModel } from './fake-models';

export const ANSWER_MODEL = Symbol('ANSWER_MODEL');
export type AnswerModelProvider = () => Promise<BaseChatModel>;

function lazy<T>(make: () => Promise<T>): () => Promise<T> {
  let cached: Promise<T> | undefined;
  return () => {
    // Retry creation after a failure (e.g. key added later) instead of caching the rejection.
    cached ??= make().catch((err) => {
      cached = undefined;
      throw err;
    });
    return cached;
  };
}

@Global()
@Module({
  providers: [
    {
      provide: VISION_READER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        config.aiMode === 'fake'
          ? new FakeVisionReader(config.batchRoot)
          : new LlmVisionReader(
              lazy(() => createChatModel(config, 'extraction')),
              config.modelTimeoutMs,
            ),
    },
    {
      provide: ANSWER_MODEL,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): AnswerModelProvider =>
        config.aiMode === 'fake'
          ? async () => new ScriptedAnswerModel()
          : lazy(() => createChatModel(config, 'answer')),
    },
  ],
  exports: [VISION_READER, ANSWER_MODEL],
})
export class AiModule {}
