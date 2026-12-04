/**
 * Pure helpers that turn an UpdateProfileDto into the Prisma update payload (T-206, T-219).
 */

import { BadRequestException } from '@nestjs/common';
import { UpdateProfileDto } from '../dto/update-profile.dto';

/** Scalar detail columns: the DTO value (incl. null = clear) is written as is. */
export const DETAIL_SCALAR_FIELDS = [
  'heightCm',
  'jobTitle',
  'homeCity',
  'educationLevel',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'kidsHas',
  'kidsWants',
  'starSign',
] as const;

/** List detail columns: null and [] both store an empty list. */
export const DETAIL_LIST_FIELDS = [
  'languages',
  'interests',
  'lookingFor',
  'values',
  'causes',
  'hiddenFields',
] as const;

/**
 * T-206: the favorite interest must be one of the profile's own interests. Returns the value to
 * write, or undefined to leave the column alone. An explicit value that is not among the
 * resulting interests is a 400; a stored favorite whose interest was just removed is cleared.
 */
export function resolveFavoriteInterest(
  existing: { interests?: readonly string[] | null; favoriteInterest?: string | null },
  dto: { interests?: readonly string[] | null; favoriteInterest?: string | null }
): string | null | undefined {
  const interests =
    dto.interests !== undefined ? (dto.interests ?? []) : (existing.interests ?? []);
  if (dto.favoriteInterest !== undefined) {
    if (dto.favoriteInterest !== null && !interests.includes(dto.favoriteInterest)) {
      throw new BadRequestException('favoriteInterest must be one of your interests');
    }
    return dto.favoriteInterest;
  }
  const stored = existing.favoriteInterest;
  return stored && !interests.includes(stored) ? null : undefined;
}

/** Builds the update payload from the fields the request carries (undefined = untouched). */
export function buildProfileUpdateData(dto: UpdateProfileDto): Record<string, unknown> {
  const updateData: Record<string, unknown> = {};
  copyCoreFields(dto, updateData);
  copyDetailFields(dto, updateData);
  syncHiddenConsentFlags(updateData);
  return updateData;
}

const CORE_FIELDS = [
  'displayName',
  'gender',
  'bio',
  'latitude',
  'longitude',
  'datingMode',
] as const;

function copyCoreFields(dto: UpdateProfileDto, updateData: Record<string, unknown>): void {
  if (dto.dateOfBirth !== undefined) updateData.dateOfBirth = new Date(dto.dateOfBirth);
  for (const field of CORE_FIELDS) {
    if (dto[field] !== undefined) updateData[field] = dto[field];
  }
}

function copyDetailFields(dto: UpdateProfileDto, updateData: Record<string, unknown>): void {
  for (const field of DETAIL_SCALAR_FIELDS) {
    if (dto[field] !== undefined) updateData[field] = dto[field];
  }
  for (const field of DETAIL_LIST_FIELDS) {
    if (dto[field] !== undefined) updateData[field] = dto[field] ?? [];
  }
}

// T-219: hiding religion or politics here also drops their consent-flow visible flag, so the
// two stay in step. Showing them again needs the consent flow (the flag is not set from here).
function syncHiddenConsentFlags(updateData: Record<string, unknown>): void {
  if (!Array.isArray(updateData.hiddenFields)) return;
  const hidden = updateData.hiddenFields as readonly string[];
  if (hidden.includes('religion')) updateData.religionVisible = false;
  if (hidden.includes('politics')) updateData.politicsVisible = false;
}
