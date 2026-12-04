/**
 * Social sign-in (Google / Apple): login, account linking and replay protection.
 * Plain collaborator of AuthService (not a Nest provider), built from the same dependencies.
 *
 * @module Identity/Auth
 */

import {
  BadRequestException,
  ConflictException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { SocialTokenVerifier, SocialProfile } from '../social-token-verifier.service';
import { SocialReplayGuard } from '../social-replay-guard.service';
import { SocialLoginDto, SocialProvider, SocialPurpose } from '../../dto/social-login.dto';
import { normalizeEmail } from '../../dto/normalize-email';
import { SessionStore } from './session-store';
import {
  SOCIAL_LINK_REQUIRED_MESSAGE,
  assertAccountActive,
  isUniqueViolation,
  sanitizeUser,
} from './auth.shared';

export class SocialAuth {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: SessionStore,
    private readonly socialVerifier: SocialTokenVerifier,
    private readonly socialReplay: SocialReplayGuard,
    private readonly logger: Logger
  ) {}

  /**
   * Social Login (Google / Apple)
   *
   * Accounts are matched by the provider's `sub`, never by email alone:
   *  1. known sub            -> sign in
   *  2. unknown sub, email belongs to an account:
   *       - provider email verified AND the account's email already verified -> link the sub
   *       - otherwise -> refuse (409): sign in with the password, then link explicitly
   *  3. unknown sub, unknown email -> create the account; emailVerified is only true when the
   *     provider vouched for the address.
   */
  async socialLogin(dto: SocialLoginDto) {
    const profile = await this.socialVerifier.verify(dto.provider, dto.idToken, dto.displayName);
    // Replay protection: before any database read or write.
    await this.socialReplay.assertFresh(profile, dto.idToken, {
      purpose: SocialPurpose.LOGIN,
      nonce: dto.nonce,
    });

    let user = await this.prisma.user.findUnique({ where: this.subWhere(profile) });
    let isNewUser = false;

    if (user) {
      assertAccountActive(user.accountStatus);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    } else {
      if (!profile.email) {
        throw new BadRequestException(
          'Email is required. Please allow email access in your social account settings.'
        );
      }
      const email = normalizeEmail(profile.email);
      const existing = await this.prisma.user.findUnique({ where: { email } });

      if (existing) {
        user = await this.linkVerifiedEmailAccount(existing, profile);
      } else {
        user = await this.createSocialUser(email, profile);
        isNewUser = true;
        this.logger.log(`New user ${user.id} created via ${profile.provider}`);
      }
    }

    const session = await this.store.issueSession(user);

    return {
      user: await sanitizeUser(this.prisma, user),
      ...session,
      isNewUser,
      provider: dto.provider,
    };
  }

  /**
   * Link a social identity to the signed-in user (the explicit link flow that
   * `socialLogin` points to when it refuses to merge by email).
   */
  async linkSocial(userId: string, dto: SocialLoginDto) {
    const profile = await this.socialVerifier.verify(dto.provider, dto.idToken, dto.displayName);
    // Replay protection: before any database read or write; the nonce must belong to this user.
    await this.socialReplay.assertFresh(profile, dto.idToken, {
      purpose: SocialPurpose.LINK,
      userId,
      nonce: dto.nonce,
    });

    const owner = await this.prisma.user.findUnique({ where: this.subWhere(profile) });
    if (owner && owner.id !== userId) {
      throw new ConflictException(
        'This social account is already linked to another BeSync account'
      );
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    assertAccountActive(user.accountStatus);

    const current = profile.provider === SocialProvider.GOOGLE ? user.googleSub : user.appleSub;
    if (current && current !== profile.sub) {
      throw new ConflictException('A different account of this provider is already linked');
    }

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: this.subData(profile),
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This social account is already linked to another BeSync account'
        );
      }
      throw error;
    }

    return { success: true, provider: profile.provider };
  }

  private async linkVerifiedEmailAccount(existing: any, profile: SocialProfile) {
    assertAccountActive(existing.accountStatus);

    // Never merge by an unverified claim on either side.
    if (!profile.emailVerified || !existing.emailVerified) {
      throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
    }

    const current =
      profile.provider === SocialProvider.GOOGLE ? existing.googleSub : existing.appleSub;
    if (current && current !== profile.sub) {
      throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
    }

    try {
      return await this.prisma.user.update({
        where: { id: existing.id },
        data: { ...this.subData(profile), lastLoginAt: new Date() },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
      }
      throw error;
    }
  }

  private async createSocialUser(email: string, profile: SocialProfile) {
    // No password for social-only accounts: store an unguessable one.
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
    try {
      return await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          // The stored hash is unguessable: deletion re-auth must use the social token instead.
          hasPassword: false,
          // Only when the provider vouched for the address; never assumed.
          emailVerified: profile.emailVerified,
          lastLoginAt: new Date(),
          ...this.subData(profile),
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(SOCIAL_LINK_REQUIRED_MESSAGE);
      }
      throw error;
    }
  }

  private subWhere(profile: SocialProfile): { googleSub: string } | { appleSub: string } {
    return profile.provider === SocialProvider.GOOGLE
      ? { googleSub: profile.sub }
      : { appleSub: profile.sub };
  }

  private subData(profile: SocialProfile): { googleSub: string } | { appleSub: string } {
    return this.subWhere(profile);
  }
}
