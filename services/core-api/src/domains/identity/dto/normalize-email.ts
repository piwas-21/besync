/**
 * Email normalisation: trim + lower-case, applied in DTO transforms and in every
 * service lookup so "Foo@X.com " and "foo@x.com" are the same account.
 *
 * @module Identity/DTO
 */

import { Transform } from 'class-transformer';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** DTO property decorator; non-strings are left alone for @IsEmail to reject. */
export const NormalizeEmail = (): PropertyDecorator =>
  Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : value));
