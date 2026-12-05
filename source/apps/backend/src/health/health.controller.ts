import { Controller, Get, Inject } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Health } from '@bill-reader/contracts';
import { APP_CONFIG, type AppConfig } from '../config/env';

@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  get(): Health {
    const fake = this.config.aiMode === 'fake';
    return {
      status: 'ok',
      aiConfigured: this.config.aiConfigured,
      provider: fake ? 'fake' : this.config.provider,
      extractionModel: fake ? 'fake' : this.config.extractionModel,
      answerModel: fake ? 'fake' : this.config.answerModel,
      maxUploadMb: Math.round(this.config.maxUploadBytes / 1024 / 1024),
    };
  }
}
