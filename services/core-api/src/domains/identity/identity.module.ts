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

import { AuthController } from './controllers/auth.controller';
import { UserController } from './controllers/user.controller';
import { ProfileController } from './controllers/profile.controller';
import { PhoneController } from './controllers/phone.controller';
import { SoulVerificationController } from './controllers/soul-verification.controller';
import { GdprController } from './controllers/gdpr.controller';
import { PhotoController } from './controllers/photo.controller';
import { PromptsController } from './controllers/prompts.controller';

import { AuthService } from './services/auth.service';
import { UserService } from './services/user.service';
import { ProfileService } from './services/profile.service';
import { SoulIdService } from './services/soul-id.service';
import { EmailService } from './services/email.service';
import { PhoneService } from './services/phone.service';
import { SoulVerificationService } from './services/soul-verification.service';
import { GdprService } from './services/gdpr.service';
import { PhotoService } from './services/photo.service';
import { PromptsService } from './services/prompts.service';
import { StorageModule } from '../../common/storage/storage.module';

import { FastifyMultipartSupport } from './interceptors/selfie-upload.interceptor';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('JWT_EXPIRES_IN', '7d') as any,
        },
      }),
    }),
    StorageModule,
  ],
  controllers: [AuthController, UserController, ProfileController, PhoneController, SoulVerificationController, GdprController, PhotoController, PromptsController],
  providers: [
    AuthService,
    UserService,
    ProfileService,
    SoulIdService,
    EmailService,
    PhoneService,
    SoulVerificationService,
    GdprService,
    PhotoService,
    PromptsService,
    JwtStrategy,
    JwtAuthGuard,
    FastifyMultipartSupport,
  ],
  exports: [
    AuthService,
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

