/**
 * Connection Domain Module
 *
 * Handles: Alignment scoring, Matching, Vault, Serendipity Engine, Sync Signal
 */

import { Module } from '@nestjs/common';
import { AlignmentModule } from './alignment';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { SyncSignalService } from './services/sync-signal.service';
import { SyncSignalController } from './controllers/sync-signal.controller';

@Module({
  imports: [AlignmentModule, PrismaModule],
  controllers: [SyncSignalController],
  providers: [SyncSignalService],
  exports: [AlignmentModule, SyncSignalService],
})
export class ConnectionModule {}
