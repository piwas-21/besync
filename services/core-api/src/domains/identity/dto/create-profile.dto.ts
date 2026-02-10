/**
 * Create Profile DTO
 * 
 * Validation for initial profile creation after registration
 * 
 * @module Identity/Profile
 */

import {
  IsString,
  IsOptional,
  MinLength,
  MaxLength,
  IsDateString,
  IsNumber,
  Min,
  Max,
  IsEnum,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  Validate,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// Dating mode enum matching Prisma schema
enum DatingMode {
  LONG_TERM_PARTNER = 'LONG_TERM_PARTNER',
  LONG_TERM = 'LONG_TERM',
  OPEN_TO_EITHER = 'OPEN_TO_EITHER',
  SHORT_TERM = 'SHORT_TERM',
  CASUAL = 'CASUAL',
  FIGURING_OUT = 'FIGURING_OUT',
}

// Custom validator for minimum age requirement (18+)
@ValidatorConstraint({ name: 'isOver18', async: false })
class IsOver18Constraint implements ValidatorConstraintInterface {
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

export class CreateProfileDto {
  @ApiProperty({ 
    example: 'John Doe',
    description: 'Display name shown to other users',
    minLength: 2,
    maxLength: 100,
  })
  @IsString()
  @MinLength(2, { message: 'Display name must be at least 2 characters' })
  @MaxLength(100, { message: 'Display name cannot exceed 100 characters' })
  displayName!: string;

  @ApiProperty({ 
    example: '1995-05-15',
    description: 'Date of birth in ISO format (YYYY-MM-DD). Must be 18+',
  })
  @IsDateString({}, { message: 'Date of birth must be a valid ISO date string' })
  @Validate(IsOver18Constraint)
  dateOfBirth!: string;

  @ApiPropertyOptional({ 
    example: 'male',
    description: 'Gender identity (free text)',
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50, { message: 'Gender cannot exceed 50 characters' })
  gender?: string;

  @ApiPropertyOptional({ 
    example: 'Looking for genuine connections',
    description: 'Short bio about yourself',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Bio cannot exceed 500 characters' })
  bio?: string;

  @ApiPropertyOptional({ 
    example: 52.3676,
    description: 'Latitude for location (-90 to 90)',
  })
  @IsOptional()
  @IsNumber({}, { message: 'Latitude must be a number' })
  @Min(-90, { message: 'Latitude must be between -90 and 90' })
  @Max(90, { message: 'Latitude must be between -90 and 90' })
  latitude?: number;

  @ApiPropertyOptional({ 
    example: 4.9041,
    description: 'Longitude for location (-180 to 180)',
  })
  @IsOptional()
  @IsNumber({}, { message: 'Longitude must be a number' })
  @Min(-180, { message: 'Longitude must be between -180 and 180' })
  @Max(180, { message: 'Longitude must be between -180 and 180' })
  longitude?: number;

  @ApiPropertyOptional({ 
    example: 'OPEN_TO_EITHER',
    description: 'Dating intention: LONG_TERM_PARTNER, LONG_TERM, OPEN_TO_EITHER, SHORT_TERM, CASUAL, or FIGURING_OUT',
    enum: DatingMode,
  })
  @IsOptional()
  @IsEnum(DatingMode, { message: 'Dating mode must be one of: LONG_TERM_PARTNER, LONG_TERM, OPEN_TO_EITHER, SHORT_TERM, CASUAL, FIGURING_OUT' })
  datingMode?: DatingMode;
}
