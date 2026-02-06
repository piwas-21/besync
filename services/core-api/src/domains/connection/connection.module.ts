/**
 * Connection Domain Module
 *
 * Handles: Alignment scoring, Matching, Vault, Serendipity Engine, Sync Signal
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AlignmentModule } from './alignment';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { IdentityModule } from '../identity/identity.module';
import { SyncSignalService } from './services/sync-signal.service';
import { SyncSignalController } from './controllers/sync-signal.controller';
import { VaultService } from './services/vault.service';
import { VaultController } from './controllers/vault.controller';

@Module({
  imports: [AlignmentModule, PrismaModule, ConfigModule, IdentityModule],
  controllers: [SyncSignalController, VaultController],
  providers: [SyncSignalService, VaultService],
  exports: [AlignmentModule, SyncSignalService, VaultService],
})
export class ConnectionModule {}

