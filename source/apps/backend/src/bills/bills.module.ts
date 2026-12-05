import { Module } from '@nestjs/common';
import { ExtractionModule } from '../extraction/extraction.module';
import { BrainModule } from '../brain/brain.module';
import { BillsController } from './bills.controller';
import { SessionStore } from './session.store';

@Module({
  imports: [ExtractionModule, BrainModule],
  controllers: [BillsController],
  providers: [SessionStore],
  exports: [SessionStore],
})
export class BillsModule {}
