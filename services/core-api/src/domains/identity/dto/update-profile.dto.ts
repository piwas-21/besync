/**
 * Update Profile DTO
 * 
 * Partial update for profile fields - all fields optional
 * 
 * @module Identity/Profile
 */

import { PartialType } from '@nestjs/swagger';
import { CreateProfileDto } from './create-profile.dto';

export class UpdateProfileDto extends PartialType(CreateProfileDto) {}
