/**
 * Profile pause (T-075): "hide me from new people". Free, separate from the Premium Flex pause.
 */

import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class SetProfilePauseDto {
  @ApiProperty({ description: 'true hides the profile from new people, false resumes it' })
  @IsBoolean()
  paused!: boolean;
}

export interface ProfilePauseState {
  paused: boolean;
  /** When the pause started; null while the profile is visible. */
  pausedAt: Date | null;
}

/** Error code of the 409 a paused user gets when sending a new like or Sync Signal. */
export const PROFILE_PAUSED = 'PROFILE_PAUSED';
