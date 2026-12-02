/**
 * Connection Domain Module
 *
 * Handles: Alignment scoring, Matching, retired Vault (read-only, moved into filters, T-222), Serendipity Engine, Sync Signal, Discovery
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
import { VaultMigrationService } from './services/vault-migration.service';
import { DiscoveryService } from './services/discovery.service';
import { DiscoveryCountService } from './services/discovery-count.service';
import { DiscoveryFilterSettingsService } from './services/discovery-filter-settings.service';
import { PassUndoService } from './services/pass-undo.service';
import { DiscoveryController } from './controllers/discovery.controller';
import { LikesController } from './controllers/likes.controller';
import { ReceivedLikesService } from './services/received-likes.service';

@Module({
  imports: [AlignmentModule, PrismaModule, ConfigModule, IdentityModule],
  controllers: [SyncSignalController, DiscoveryController, LikesController],
  providers: [
    SyncSignalService,
    VaultService,
    VaultMigrationService,
    DiscoveryService,
    DiscoveryCountService,
    DiscoveryFilterSettingsService,
    PassUndoService,
    YourTurnService,
    ReceivedLikesService,
  ],
  exports: [AlignmentModule, SyncSignalService, VaultService, DiscoveryService],
})
export class ConnectionModule {}
