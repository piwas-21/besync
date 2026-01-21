/**
 * Identity Domain Module
 *
 * Handles: User authentication, profiles, Soul ID verification, sessions
 * Digital Renaissance Features: Soul ID (ZKP), Sensory Profile
 *
 * @module Identity
 */

import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';

import { AuthController } from './controllers/auth.controller';
import { UserController } from './controllers/user.controller';
import { ProfileController } from './controllers/profile.controller';

import { AuthService } from './services/auth.service';
import { UserService } from './services/user.service';
import { ProfileService } from './services/profile.service';
import { SoulIdService } from './services/soul-id.service';
import { EmailService } from './services/email.service';

import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('JWT_EXPIRES_IN', '7d'),
        },
      }),
    }),
  ],
  controllers: [AuthController, UserController, ProfileController],
  providers: [
    AuthService,
    UserService,
    ProfileService,
    SoulIdService,
    EmailService,
    JwtStrategy,
  ],
  exports: [AuthService, UserService, ProfileService, SoulIdService, EmailService],
})
export class IdentityModule {}

