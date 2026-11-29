/**
 * Sensitive profile fields (T-114)
 *
 * PUT    /profiles/me/sensitive/:field  - store religion|politics with explicit consent
 * DELETE /profiles/me/sensitive/:field  - withdraw consent and erase the value
 *
 * @module Identity/Profile
 */

import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { SensitiveProfileService } from '../services/sensitive-profile.service';
import {
  SetSensitiveProfileFieldDto,
  type SensitiveFieldResult,
} from '../dto/sensitive-profile.dto';
import type { SensitiveProfileField } from '../constants/profile-options';

/** Enum-like object for ParseEnumPipe: anything but religion|politics is a 400. */
export const SENSITIVE_FIELD_PARAM = { religion: 'religion', politics: 'politics' } as const;

const fieldPipe = () => new ParseEnumPipe(SENSITIVE_FIELD_PARAM);

@ApiTags('Profiles')
@Controller('profiles/me/sensitive')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProfileSensitiveController {
  constructor(private readonly sensitive: SensitiveProfileService) {}

  @Put(':field')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Store my religion or political view (needs explicit consent)',
    description:
      'Special-category data (GDPR Art. 9). `consent` must be literally true; the consent is ' +
      'recorded in the consent history. `visible` (default false) shows the value on the public ' +
      'profile, except PREFER_NOT_TO_SAY which is never shown.',
  })
  @ApiParam({ name: 'field', enum: ['religion', 'politics'] })
  @ApiResponse({ status: 200, description: '{ field, value, visible, consentedAt }' })
  @ApiResponse({ status: 400, description: 'Unknown field, invalid value or consent is not true' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  set(
    @Request() req: AuthenticatedRequest,
    @Param('field', fieldPipe()) field: SensitiveProfileField,
    @Body() dto: SetSensitiveProfileFieldDto
  ): Promise<SensitiveFieldResult> {
    return this.sensitive.set(req.user.sub, field, dto);
  }

  @Delete(':field')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Withdraw consent and erase my religion or political view',
    description: 'Idempotent. Records the withdrawal, clears the value and hides it.',
  })
  @ApiParam({ name: 'field', enum: ['religion', 'politics'] })
  @ApiResponse({ status: 204, description: 'Erased (or nothing was stored)' })
  @ApiResponse({ status: 400, description: 'Unknown field' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  async withdraw(
    @Request() req: AuthenticatedRequest,
    @Param('field', fieldPipe()) field: SensitiveProfileField
  ): Promise<void> {
    await this.sensitive.withdraw(req.user.sub, field);
  }
}
