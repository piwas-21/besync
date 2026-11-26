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

import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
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
  /** The token's `nonce` claim, when it carries one (compared by SocialReplayGuard, not here). */
  nonce?: string;
  /** The token's `exp` (seconds since the epoch); bounds how long a burned token is remembered. */
  expiresAt?: number;
  /** Apple only: false when the device could not put a nonce into the token (`nonce_supported`). */
  nonceSupported?: boolean;
}

/** Apple sends email_verified as the string "true" in some token versions. */
function isTrue(value: unknown): boolean {
  return value === true || value === 'true';
}

/** A boolean claim that may arrive as a boolean or as "true" / "false"; undefined when absent. */
function readBooleanClaim(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

/**
 * Merge a comma-separated list variable with a legacy single-value variable into
 * a trimmed, de-duplicated list of client ids (empties ignored, order kept).
 */
export function parseClientIds(...raw: Array<string | undefined>): string[] {
  const ids = raw
    .flatMap((value) => (value ?? '').split(','))
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  return Array.from(new Set(ids));
}

@Injectable()
export class SocialTokenVerifier {
  private readonly logger = new Logger(SocialTokenVerifier.name);
  private readonly googleClient: OAuth2Client;
  private readonly googleClientIds: readonly string[];
  private readonly appleClientIds: readonly string[];

  constructor(private readonly config: ConfigService) {
    // *_CLIENT_IDS (list) plus the legacy single *_CLIENT_ID, merged.
    const read = (key: string) => this.config.get<string>(key, '');
    this.googleClientIds = parseClientIds(read('GOOGLE_CLIENT_IDS'), read('GOOGLE_CLIENT_ID'));
    this.appleClientIds = parseClientIds(read('APPLE_CLIENT_IDS'), read('APPLE_CLIENT_ID'));
    this.googleClient = new OAuth2Client();
    if (this.googleClientIds.length === 0) {
      this.logger.warn(
        'Google social login disabled: set GOOGLE_CLIENT_IDS (or legacy GOOGLE_CLIENT_ID)'
      );
    }
    if (this.appleClientIds.length === 0) {
      this.logger.warn(
        'Apple social login disabled: set APPLE_CLIENT_IDS (or legacy APPLE_CLIENT_ID)'
      );
    }
  }

  async verify(
    provider: SocialProvider,
    idToken: string,
    displayName?: string
  ): Promise<SocialProfile> {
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
    if (this.googleClientIds.length === 0) {
      throw new BadRequestException(
        'Google authentication is not configured. Set GOOGLE_CLIENT_IDS in .env'
      );
    }

    const ticket = await this.googleClient.verifyIdToken({
      idToken,
      audience: [...this.googleClientIds],
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      throw new UnauthorizedException('Google token does not contain an email address');
    }
    // Defense in depth: aud is checked by the library; azp (when present) must also be ours.
    if (!payload.aud || !this.googleClientIds.includes(payload.aud)) {
      throw new UnauthorizedException('Google token audience is not allowed');
    }
    if (payload.azp && !this.googleClientIds.includes(payload.azp)) {
      throw new UnauthorizedException('Google token authorized party is not allowed');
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
      nonce: typeof payload.nonce === 'string' ? payload.nonce : undefined,
      expiresAt: typeof payload.exp === 'number' ? payload.exp : undefined,
    };
  }

  private async verifyApple(idToken: string, displayName?: string): Promise<SocialProfile> {
    if (this.appleClientIds.length === 0) {
      throw new BadRequestException(
        'Apple authentication is not configured. Set APPLE_CLIENT_IDS in .env'
      );
    }

    const payload = (await appleSignin.verifyIdToken(idToken, {
      audience: [...this.appleClientIds],
      ignoreExpiration: false,
    })) as {
      sub?: string;
      email?: string;
      email_verified?: unknown;
      nonce?: unknown;
      nonce_supported?: unknown;
      exp?: unknown;
    };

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
      nonce: typeof payload.nonce === 'string' ? payload.nonce : undefined,
      expiresAt: typeof payload.exp === 'number' ? payload.exp : undefined,
      nonceSupported: readBooleanClaim(payload.nonce_supported),
    };
  }
}
