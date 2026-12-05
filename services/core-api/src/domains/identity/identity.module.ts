/**
 * Identity Domain Module
 *
 * Handles: User authentication, profiles, Soul ID verification, sessions
 * Digital Renaissance Features: Soul ID (ZKP), Sensory Profile
 *
 * @module Identity
 */

import { Module } from '@nestjs/common';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { AuthController } from './controllers/auth.controller';
import { ProfileController } from './controllers/profile.controller';
import { ProfileSensitiveController } from './controllers/profile-sensitive.controller';
import { ProfilePauseController } from './controllers/profile-pause.controller';
import { UserTimezoneController } from './controllers/user-timezone.controller';
import { PhoneController } from './controllers/phone.controller';
import { SoulVerificationController } from './controllers/soul-verification.controller';
import { GdprController } from './controllers/gdpr.controller';
import { PhotoController } from './controllers/photo.controller';
import { PromptsController } from './controllers/prompts.controller';

import { AuthService } from './services/auth.service';
import { UserService } from './services/user.service';
import { ProfileService } from './services/profile.service';
import { SensitiveProfileService } from './services/sensitive-profile.service';
import { ProfilePauseService } from './services/profile-pause.service';
import { UserTimezoneService } from './services/user-timezone.service';
import { SoulIdService } from './services/soul-id.service';
import { EmailService } from './services/email.service';
import { PhoneService } from './services/phone.service';
import { SoulVerificationService } from './services/soul-verification.service';
import { GdprService } from './services/gdpr.service';
import { PhotoService } from './services/photo.service';
import { PromptsService } from './services/prompts.service';
import { DeletionReauthService } from './services/deletion-reauth.service';
import { GdprExportService } from './services/gdpr-export.service';
import { AccountPurgeJob } from './jobs/account-purge.job';
import { VaultService } from '../connection/services/vault.service';
import { StorageModule } from '../../common/storage/storage.module';

import { FastifyMultipartSupport } from './interceptors/selfie-upload.interceptor';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { SessionEventsService } from './services/session-events.service';
import { SocialTokenVerifier } from './services/social-token-verifier.service';
import { SocialReplayGuard } from './services/social-replay-guard.service';
import { SocialNonceAuthGuard } from './guards/social-nonce-auth.guard';
import { assertJwtSecret, parseDurationSeconds, DEFAULT_ACCESS_TTL } from './config/jwt-config';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        // Refuses a short / placeholder secret in production (boot fails)
        secret: assertJwtSecret(config.get<string>('JWT_SECRET'), process.env.NODE_ENV),
        signOptions: {
          // Short-lived access token; sessions are extended by the rotating refresh token
          expiresIn: parseDurationSeconds(config.get<string>('JWT_ACCESS_TTL', DEFAULT_ACCESS_TTL)),
        },
      }),
    }),
    StorageModule,
    // Daily account purge job (GDPR hard delete after the grace period)
    ScheduleModule.forRoot(),
  ],
  controllers: [
    AuthController,
    ProfileController,
    ProfileSensitiveController,
    ProfilePauseController,
    UserTimezoneController,
    PhoneController,
    SoulVerificationController,
    GdprController,
    PhotoController,
    PromptsController,
  ],
  providers: [
    AuthService,
    UserService,
    ProfileService,
    SensitiveProfileService,
    ProfilePauseService,
    UserTimezoneService,
    SoulIdService,
    EmailService,
    PhoneService,
    SoulVerificationService,
    GdprService,
    GdprExportService,
    DeletionReauthService,
    AccountPurgeJob,
    // The export decrypts the owner's Vault. A module-local instance (stateless: the keys come
    // from config) avoids a circular IdentityModule <-> ConnectionModule import.
    VaultService,
    PhotoService,
    PromptsService,
    JwtStrategy,
    JwtAuthGuard,
    FastifyMultipartSupport,
    SessionEventsService,
    SocialTokenVerifier,
    SocialReplayGuard,
    SocialNonceAuthGuard,
  ],
  exports: [
    AuthService,
    SessionEventsService,
    UserService,
    ProfileService,
    SoulIdService,
    EmailService,
    PhoneService,
    SoulVerificationService,
    GdprService,
    PhotoService,
    PromptsService,
    PassportModule,
    JwtModule,
    JwtAuthGuard,
  ],
})
export class IdentityModule {}
