/**
 * Update Profile DTO
 *
 * Partial update for profile fields - all fields optional. Includes the profile details v1
 * (T-114); religion/politics are deliberately absent (see sensitive-profile.dto.ts).
 *
 * @module Identity/Profile
 */

import { IntersectionType, PartialType } from '@nestjs/swagger';
import { CreateProfileDto } from './create-profile.dto';
import { ProfileDetailsDto } from './profile-details.dto';

export class UpdateProfileDto extends IntersectionType(
  PartialType(CreateProfileDto),
  ProfileDetailsDto
) {}
