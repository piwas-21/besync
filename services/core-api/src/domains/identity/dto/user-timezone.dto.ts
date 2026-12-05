/**
 * User timezone (T-197): the device's IANA zone, e.g. "Europe/Amsterdam". It decides where the
 * user's "today" starts (daily like allowance, like exclusion, Sync Signal count).
 */

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Longest IANA zone name accepted; the real ones are well under 40 characters. */
export const TIMEZONE_MAX_LENGTH = 64;

/** A zone change is accepted at most once per this many milliseconds (first set is free). */
export const TIMEZONE_CHANGE_WINDOW_MS = 24 * 60 * 60 * 1000;

export class SetTimezoneDto {
  @ApiProperty({ example: 'Europe/Amsterdam', description: 'IANA timezone of the device' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(TIMEZONE_MAX_LENGTH)
  timezone!: string;
}

export interface TimezoneState {
  /** The zone now stored for the user (not necessarily the one sent: see `changed`). */
  timezone: string | null;
  /** False when the change was ignored (same zone, or a change within the last 24 h). */
  changed: boolean;
}
