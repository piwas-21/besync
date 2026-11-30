/**
 * Connection Domain Module
 *
 * Handles: Alignment scoring, Matching, Vault, Serendipity Engine, Sync Signal, Discovery
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AlignmentModule } from './alignment';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { IdentityModule } from '../identity/identity.module';
import { YourTurnService } from '../communication/services/your-turn.service';
import { SyncSignalService } from './services/sync-signal.service';
import { SyncSignalController } from './controllers/sync-signal.controller';
import { VaultService } from './services/vault.service';
import { VaultController } from './controllers/vault.controller';
import { DiscoveryService } from './services/discovery.service';
import { PassUndoService } from './services/pass-undo.service';
import { DiscoveryController } from './controllers/discovery.controller';

@Module({
  imports: [AlignmentModule, PrismaModule, ConfigModule, IdentityModule],
  controllers: [SyncSignalController, VaultController, DiscoveryController],
  providers: [SyncSignalService, VaultService, DiscoveryService, PassUndoService, YourTurnService],
  exports: [AlignmentModule, SyncSignalService, VaultService, DiscoveryService],
})
export class ConnectionModule {}
