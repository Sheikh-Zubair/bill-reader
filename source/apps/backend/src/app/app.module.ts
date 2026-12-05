import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from '../config/config.module';
import { AiModule } from '../ai/ai.module';
import { BillsModule } from '../bills/bills.module';
import { BatchModule } from '../batch/batch.module';
import { HealthController } from '../health/health.controller';

@Module({
  imports: [
    AppConfigModule,
    AiModule,
    BillsModule,
    BatchModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
