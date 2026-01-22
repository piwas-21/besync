/**
 * Connection Domain Module
 *
 * Handles: Alignment scoring, Matching, Vault, Serendipity Engine
 */

import { Module } from '@nestjs/common';
import { AlignmentModule } from './alignment';

@Module({
  imports: [AlignmentModule],
  controllers: [],
  providers: [],
  exports: [AlignmentModule],
})
export class ConnectionModule {}

