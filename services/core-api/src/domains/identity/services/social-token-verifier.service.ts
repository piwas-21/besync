/**
 * Social Token Verifier
 *
 * Cryptographically verifies Google / Apple ID tokens and returns the provider
 * identity. Account linking is keyed on the provider's stable `sub`; the email is
 * only trusted when the provider says it is verified.
 *
 * Google: google-auth-library verifyIdToken (RS256 signature against Google's JWKS +
 *         audience). `email_verified` MUST be exactly true.
 * Apple:  apple-signin-auth verifyIdToken (JWKS + audience + issuer). When
 *         `email_verified` is present it must be true ("true" string or boolean).
 *
 * @module Identity/Auth
 */

import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import * as appleSignin from 'apple-signin-auth';
import { SocialProvider } from '../dto/social-login.dto';

export interface SocialProfile {
  provider: SocialProvider;
  /** Stable provider user id (the `sub` claim). The link key. */
  sub: string;
  /** Lower-cased by the caller; may be absent (Apple after the first sign-in). */
  email?: string;
  /** True only when the provider explicitly vouches for the email. */
  emailVerified: boolean;
  name?: string;
}

/** Apple sends email_verified as the string "true" in some token versions. */
function isTrue(value: unknown): boolean {
  return value === true || value === 'true';
}

@Injectable()
export class SocialTokenVerifier {
  private readonly logger = new Logger(SocialTokenVerifier.name);
  private readonly googleClient: OAuth2Client;
  private readonly googleClientId: string;
  private readonly appleClientId: string;

  constructor(private readonly config: ConfigService) {
    this.googleClientId = this.config.get<string>('GOOGLE_CLIENT_ID', '');
    this.appleClientId = this.config.get<string>('APPLE_CLIENT_ID', '');
    this.googleClient = new OAuth2Client(this.googleClientId);
  }

  async verify(provider: SocialProvider, idToken: string, displayName?: string): Promise<SocialProfile> {
    try {
      switch (provider) {
        case SocialProvider.GOOGLE:
          return await this.verifyGoogle(idToken);
        case SocialProvider.APPLE:
          return await this.verifyApple(idToken, displayName);
        default:
          throw new BadRequestException(`Unsupported provider: ${provider}`);
      }
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`Social token verification failed for ${provider}`, error);
      throw new UnauthorizedException('Invalid social login token');
    }
  }

  private async verifyGoogle(idToken: string): Promise<SocialProfile> {
    if (!this.googleClientId) {
      throw new BadRequestException(
        'Google authentication is not configured. Set GOOGLE_CLIENT_ID in .env',
      );
    }

    const ticket = await this.googleClient.verifyIdToken({
      idToken,
      audience: this.googleClientId,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      throw new UnauthorizedException('Google token does not contain an email address');
    }
    if (payload.email_verified !== true) {
      throw new UnauthorizedException('Your Google account email is not verified');
    }

    return {
      provider: SocialProvider.GOOGLE,
      sub: payload.sub,
      email: payload.email,
      emailVerified: true,
      name: payload.name || payload.given_name,
    };
  }

  private async verifyApple(idToken: string, displayName?: string): Promise<SocialProfile> {
    if (!this.appleClientId) {
      throw new BadRequestException(
        'Apple authentication is not configured. Set APPLE_CLIENT_ID in .env',
      );
    }

    const payload = (await appleSignin.verifyIdToken(idToken, {
      audience: this.appleClientId,
      ignoreExpiration: false,
    })) as { sub?: string; email?: string; email_verified?: unknown };

    if (!payload.sub) {
      throw new UnauthorizedException('Apple token does not contain a subject');
    }
    const claimPresent = payload.email_verified !== undefined && payload.email_verified !== null;
    if (claimPresent && !isTrue(payload.email_verified)) {
      throw new UnauthorizedException('Your Apple account email is not verified');
    }

    return {
      provider: SocialProvider.APPLE,
      sub: payload.sub,
      email: payload.email,
      // Only a present, true claim vouches for the address.
      emailVerified: Boolean(payload.email) && claimPresent,
      name: displayName, // Apple only sends name on first auth
    };
  }
}
