/**
 * Date planner DTOs (T-071)
 *
 * @module Communication/DatePlanner
 */

import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { cleanLikeText, MaxCodePoints } from '../../connection/dto/discovery.dto';
import type { MessageResponseDto } from './chat.dto';

export const MAX_AVAILABILITY_DATES = 7;
export const MAX_PLACE_LENGTH = 120;
export const MAX_PLAN_NOTE_LENGTH = 300;

/** ISO 8601 datetime with an explicit offset: a naive time would depend on the server zone. */
export const OFFSET_DATETIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Why a plan was cancelled; the kind wording is rendered by the app from the key. */
export const CANCEL_REASON_KEYS = ['something_came_up', 'not_feeling_it', 'reschedule'] as const;
export type CancelReasonKey = (typeof CANCEL_REASON_KEYS)[number];

/** Keys of the system messages the date planner writes into the chat. */
export const DATE_SYSTEM_KEYS = {
  proposed: 'date_proposed',
  confirmed: 'date_confirmed',
  declined: 'date_declined',
  cancelled: 'date_cancelled',
} as const;

export class SetAvailabilityDto {
  @ApiProperty({
    description: 'Free evenings, YYYY-MM-DD (Europe/Amsterdam), 1 to 7 unique, today .. today + 14',
    example: ['2026-12-05', '2026-12-06'],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_AVAILABILITY_DATES)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(DAY_PATTERN, { each: true, message: 'each date must be YYYY-MM-DD' })
  dates!: string[];
}

export class ProposeDatePlanDto {
  @ApiProperty({ description: 'A day both of you are free, YYYY-MM-DD', example: '2026-12-05' })
  @IsString()
  @Matches(DAY_PATTERN, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @ApiProperty({ description: 'Start time HH:mm, Europe/Amsterdam', example: '19:30' })
  @IsString()
  @Matches(TIME_PATTERN, { message: 'time must be HH:mm' })
  time!: string;

  @ApiProperty({ description: 'Where, 1 to 120 characters', maxLength: MAX_PLACE_LENGTH })
  @Transform(({ value }: { value: unknown }) => cleanLikeText(value))
  @IsString()
  @IsNotEmpty()
  @MaxCodePoints(MAX_PLACE_LENGTH)
  place!: string;

  @ApiPropertyOptional({ description: 'Optional note, up to 300 characters' })
  @Transform(({ value }: { value: unknown }) => cleanLikeText(value))
  @IsOptional()
  @IsString()
  @MaxCodePoints(MAX_PLAN_NOTE_LENGTH)
  note?: string;
}

export class CancelDatePlanDto {
  @ApiPropertyOptional({ enum: CANCEL_REASON_KEYS })
  @IsOptional()
  @IsIn(CANCEL_REASON_KEYS)
  reasonKey?: CancelReasonKey;
}

export class SetCheckInDto {
  @ApiProperty({
    description: 'When to be asked how it is going (ISO 8601); between the start and 6 hours later',
  })
  @IsDateString()
  @Matches(OFFSET_DATETIME, { message: 'at must carry an offset (Z or +HH:MM)' })
  at!: string;
}

/** What the caller sees of their own check-in. */
export class DateCheckInView {
  at!: string;
  sent!: boolean;
}

/** A plan as both participants see it; `checkIn` is only ever the caller's own. */
export class DatePlanView {
  id!: string;
  conversationId!: string;
  proposedBy!: string;
  state!: 'PROPOSED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';
  /** YYYY-MM-DD, Europe/Amsterdam */
  date!: string;
  /** HH:mm, Europe/Amsterdam */
  time!: string;
  startsAt!: string;
  place!: string;
  note!: string | null;
  cancelReasonKey!: CancelReasonKey | null;
  cancelledBy!: string | null;
  createdAt!: string;
  updatedAt!: string;
  checkIn?: DateCheckInView | null;
}

/** `{ myDates, overlap }`; the other person's own set is never part of it. */
export class AvailabilityView {
  myDates!: string[];
  overlap!: string[];
}

/** Payload of the `date_plan_updated` socket event (no check-in: it is per user). */
export class DatePlanUpdatedPayload {
  conversationId!: string;
  plan!: DatePlanView;
  /** The system message written into the chat, when the change has one. */
  message?: MessageResponseDto;
}
