import { Module } from '@nestjs/common';
import { ExtractionModule } from '../extraction/extraction.module';
import { BrainModule } from '../brain/brain.module';
import { BatchController } from './batch.controller';
import { BatchService } from './batch.service';

@Module({
  imports: [ExtractionModule, BrainModule],
  controllers: [BatchController],
  providers: [BatchService],
  exports: [BatchService],
})
export class BatchModule {}
