/**
 * Connection Domain Module
 * 
 * Handles: Matching, The Vault, Serendipity Engine, Likes, Blocks
 * Digital Renaissance Features: The Vault (Shadow Self Filtering), Serendipity Engine
 */

import { Module } from '@nestjs/common';
import { MatchController } from './controllers/match.controller';
import { LikeController } from './controllers/like.controller';
import { VaultController } from './controllers/vault.controller';
import { MatchService } from './services/match.service';
import { LikeService } from './services/like.service';
import { VaultService } from './services/vault.service';
import { SerendipityService } from './services/serendipity.service';

@Module({
  controllers: [MatchController, LikeController, VaultController],
  providers: [MatchService, LikeService, VaultService, SerendipityService],
  exports: [MatchService, LikeService, VaultService, SerendipityService],
})
export class ConnectionModule {}
