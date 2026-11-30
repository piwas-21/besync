/**
 * Safety DTOs
 * Validation for block, report and admin moderation requests.
 */

import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum ReportReasonDto {
  FAKE_PROFILE = 'FAKE_PROFILE',
  HARASSMENT = 'HARASSMENT',
  INAPPROPRIATE_CONTENT = 'INAPPROPRIATE_CONTENT',
  SPAM = 'SPAM',
  UNDERAGE = 'UNDERAGE',
  SCAM = 'SCAM',
  OTHER = 'OTHER',
}

export enum ReportStatusDto {
  PENDING = 'PENDING',
  REVIEWING = 'REVIEWING',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
}

export enum ReviewStatusDto {
  REVIEWING = 'REVIEWING',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
}

export enum ModerationActionDto {
  NONE = 'NONE',
  SUSPEND = 'SUSPEND',
  BAN = 'BAN',
}

export class CreateBlockDto {
  @ApiProperty({ description: 'ID of the user to block' })
  @IsUUID()
  blockedUserId!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateReportDto {
  @ApiProperty({ description: 'ID of the user being reported' })
  @IsUUID()
  reportedUserId!: string;

  @ApiProperty({ enum: ReportReasonDto })
  @IsEnum(ReportReasonDto)
  reason!: ReportReasonDto;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ description: 'Conversation where the incident happened' })
  @IsOptional()
  @IsUUID()
  conversationId?: string;
}

export class ListReportsQueryDto {
  @ApiPropertyOptional({ enum: ReportStatusDto })
  @IsOptional()
  @IsEnum(ReportStatusDto)
  status?: ReportStatusDto;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ListMyReportsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class UpdateReportDto {
  @ApiProperty({ enum: ReviewStatusDto })
  @IsEnum(ReviewStatusDto)
  status!: ReviewStatusDto;

  @ApiPropertyOptional({ enum: ModerationActionDto })
  @IsOptional()
  @IsEnum(ModerationActionDto)
  action?: ModerationActionDto;
}
