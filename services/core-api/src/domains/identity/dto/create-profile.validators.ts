/**
 * Validators and enums for CreateProfileDto. See create-profile.dto.ts.
 *
 * @module Identity/Profile
 */

import { ValidatorConstraint, ValidatorConstraintInterface } from 'class-validator';

// Dating mode enum matching Prisma schema
export enum DatingMode {
  LONG_TERM_PARTNER = 'LONG_TERM_PARTNER',
  LONG_TERM = 'LONG_TERM',
  OPEN_TO_EITHER = 'OPEN_TO_EITHER',
  SHORT_TERM = 'SHORT_TERM',
  CASUAL = 'CASUAL',
  FIGURING_OUT = 'FIGURING_OUT',
}

// Custom validator for minimum age requirement (18+)
@ValidatorConstraint({ name: 'isOver18', async: false })
export class IsOver18Constraint implements ValidatorConstraintInterface {
  validate(dateOfBirth: string): boolean {
    if (!dateOfBirth) return false;

    const birth = new Date(dateOfBirth);
    const today = new Date();

    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();

    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
      age--;
    }

    return age >= 18;
  }

  defaultMessage(): string {
    return 'You must be at least 18 years old to create a profile';
  }
}
