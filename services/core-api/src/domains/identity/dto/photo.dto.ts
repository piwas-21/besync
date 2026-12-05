/**
 * Request bodies of the photo endpoints. The global ValidationPipe forbids undecorated
 * properties, so every field needs a class-validator decorator to be accepted at all.
 *
 * @module Identity/Photos
 */

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { MAX_PHOTOS } from '../services/photo-helpers';

export class RequestUploadDto {
  /** Checked against the allowed image types by the service (its own error message). */
  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  @MaxLength(100)
  contentType!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLive?: boolean;
}

export class ConfirmUploadDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLive?: boolean;
}

export class ReorderPhotosDto {
  @ApiProperty({ type: [String], description: `Photo ids in the new order (max ${MAX_PHOTOS}).` })
  @IsArray()
  @ArrayMaxSize(MAX_PHOTOS)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  photoIds!: string[];
}
