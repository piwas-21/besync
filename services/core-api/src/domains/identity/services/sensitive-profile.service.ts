/**
 * Sensitive profile fields (T-114): religion and political views are special-category data
 * (GDPR Art. 9), stored only with explicit consent.
 *
 * - set: ONE transaction appends a granted ConsentRecord (SENSITIVE_*) and writes value + visible.
 * - withdraw: ONE transaction appends a withdrawn ConsentRecord, clears the value and hides it.
 * Invariant: the value is non-null only while the newest consent record of that type is granted.
 * Every value, PREFER_NOT_TO_SAY included, needs consent. The consent history is append-only and
 * is exported with the user's data; the values themselves go with the profile (cascade at purge).
 *
 * @module Identity/Profile
 */

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConsentType } from '../../../../prisma/generated/prisma/enums';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  SENSITIVE_PROFILE_FIELDS,
  SENSITIVE_VALUES,
  type SensitiveProfileField,
} from '../constants/profile-options';
import type {
  SensitiveFieldResult,
  SetSensitiveProfileFieldDto,
} from '../dto/sensitive-profile.dto';
import { CURRENT_CONSENT_VERSION } from './gdpr-consent';

const COLUMNS = {
  religion: {
    value: 'religion',
    visible: 'religionVisible',
    consent: ConsentType.SENSITIVE_RELIGION,
  },
  politics: {
    value: 'politics',
    visible: 'politicsVisible',
    consent: ConsentType.SENSITIVE_POLITICS,
  },
} as const;

/** The hidden list with `field` added or removed (T-219: kept in step with the visible flag). */
function withHidden(
  current: readonly string[] | undefined,
  field: string,
  hidden: boolean
): string[] {
  const rest = (current ?? []).filter((key) => key !== field);
  return hidden ? [...rest, field] : rest;
}

export function isSensitiveProfileField(field: string): field is SensitiveProfileField {
  return (SENSITIVE_PROFILE_FIELDS as readonly string[]).includes(field);
}

@Injectable()
export class SensitiveProfileService {
  private readonly logger = new Logger(SensitiveProfileService.name);

  constructor(private readonly prisma: PrismaService) {}

  async set(
    userId: string,
    field: SensitiveProfileField,
    dto: Pick<SetSensitiveProfileFieldDto, 'consent' | 'value' | 'visible'>
  ): Promise<SensitiveFieldResult> {
    // Defence in depth: the DTO already requires `true`, a caller bypassing it must not store data.
    if (dto.consent !== true) {
      throw new BadRequestException('consent must be true to store this field');
    }
    if (!SENSITIVE_VALUES[field].includes(dto.value)) {
      throw new BadRequestException(
        `${field} must be one of: ${SENSITIVE_VALUES[field].join(', ')}`
      );
    }

    const columns = COLUMNS[field];
    const visible = dto.visible ?? false;

    const consentedAt = await this.prisma.$transaction(async (tx) => {
      const profile = await this.lockProfile(tx, userId);
      // One timestamp from the DATABASE clock, read after the lock and inside the transaction:
      // the consent row and the answer carry the same moment, and because every writer reads the
      // same clock, a later withdrawal gets a later createdAt than this grant even when the API
      // instances' own clocks are skewed.
      const consentedAt = await this.databaseNow(tx);
      await tx.consentRecord.create({
        data: {
          userId,
          type: columns.consent,
          granted: true,
          version: CURRENT_CONSENT_VERSION,
          createdAt: consentedAt,
        },
      });
      await tx.profile.update({
        where: { userId },
        data: {
          [columns.value]: dto.value,
          [columns.visible]: visible,
          hiddenFields: withHidden(profile.hiddenFields, field, !visible),
        },
      });
      return consentedAt;
    });

    this.logger.log(`Sensitive field ${field} stored for user ${userId}`);
    return { field, value: dto.value, visible, consentedAt };
  }

  /** Withdraw consent and erase the value. Idempotent: nothing stored means nothing to withdraw. */
  async withdraw(userId: string, field: SensitiveProfileField): Promise<void> {
    const columns = COLUMNS[field];

    await this.prisma.$transaction(async (tx) => {
      const profile = await this.lockProfile(tx, userId);
      const stored = profile[columns.value] !== null || profile[columns.visible] === true;
      if (!stored) return; // never stored or already withdrawn: no extra history row
      const withdrawnAt = await this.databaseNow(tx); // database clock, after the lock, like the grant

      await tx.consentRecord.create({
        data: {
          userId,
          type: columns.consent,
          granted: false,
          version: CURRENT_CONSENT_VERSION,
          createdAt: withdrawnAt,
        },
      });
      await tx.profile.update({
        where: { userId },
        data: {
          [columns.value]: null,
          [columns.visible]: false,
          hiddenFields: withHidden(profile.hiddenFields, field, true),
        },
      });
    });

    this.logger.log(`Sensitive field ${field} withdrawn for user ${userId}`);
  }

  /**
   * The database's wall clock (clock_timestamp(), not the transaction start). Call it after
   * lockProfile: writers of one profile are serialised by the lock, so their timestamps follow
   * one shared clock instead of per-instance app clocks. Stored at millisecond precision, so a
   * grant and a withdrawal in the same millisecond can tie (never reversed, only equal).
   */
  private async databaseNow(tx: Pick<PrismaService, '$queryRaw'>): Promise<Date> {
    const rows = await tx.$queryRaw<Array<{ now: Date }>>`SELECT clock_timestamp() AS "now"`;
    return rows[0]!.now;
  }

  /**
   * Lock the profile row for the rest of the transaction (same pattern as auth.service's
   * token_version lock) and read what is stored. A concurrent PUT and DELETE of the same user
   * therefore run one after the other: the newest consent record always matches the stored value.
   * Throws the 404 when the user has no profile.
   */
  private async lockProfile(
    tx: Pick<PrismaService, 'profile' | '$queryRaw'>,
    userId: string
  ): Promise<{
    religion: string | null;
    religionVisible: boolean;
    politics: string | null;
    politicsVisible: boolean;
    hiddenFields: string[];
  }> {
    const locked = await tx.$queryRaw<Array<{ one: number }>>`
      SELECT 1 AS "one" FROM "profiles" WHERE "user_id" = ${userId}::uuid FOR UPDATE`;
    if (locked.length === 0) {
      throw new NotFoundException('Profile not found');
    }
    const profile = await tx.profile.findUnique({
      where: { userId },
      select: {
        religion: true,
        religionVisible: true,
        politics: true,
        politicsVisible: true,
        hiddenFields: true,
      },
    });
    if (!profile) {
      throw new NotFoundException('Profile not found');
    }
    return profile;
  }
}
