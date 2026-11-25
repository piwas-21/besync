/**
 * Alignment Module
 *
 * NestJS module for alignment scoring integration with ai-service.
 */

import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { IdentityModule } from '../../identity/identity.module';
import { AlignmentController } from './alignment.controller';
import { AlignmentService } from './alignment.service';

@Module({
  imports: [
    HttpModule.register({
      timeout: 10000,
      maxRedirects: 5,
    }),
    ConfigModule,
    IdentityModule, // provides the Passport 'jwt' strategy used by JwtAuthGuard
  ],
  controllers: [AlignmentController],
  providers: [AlignmentService],
  exports: [AlignmentService],
})
export class AlignmentModule {}
