/**
 * User timezone (T-197)
 *
 * PUT /profile/timezone - { timezone } the device's IANA zone (idempotent)
 *
 * @module Identity/UserTimezone
 */

import { Body, Controller, HttpCode, HttpStatus, Put, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { UserTimezoneService } from '../services/user-timezone.service';
import { SetTimezoneDto, type TimezoneState } from '../dto/user-timezone.dto';

@ApiTags('Profiles')
@Controller('profile')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class UserTimezoneController {
  constructor(private readonly timezones: UserTimezoneService) {}

  @Put('timezone')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Set the device timezone (where the user's day starts)",
    description:
      'Send the device IANA zone, e.g. Europe/Amsterdam. It decides when "today" starts for the ' +
      'daily like allowance. The first set is always accepted; a different zone is accepted at ' +
      'most once per 24 h, otherwise it is ignored (200, `changed: false`, the stored zone is ' +
      'returned). An unknown zone is a 400.',
  })
  @ApiResponse({ status: 200, description: '{ timezone, changed }' })
  @ApiResponse({ status: 400, description: 'TIMEZONE_INVALID' })
  set(@Request() req: AuthenticatedRequest, @Body() dto: SetTimezoneDto): Promise<TimezoneState> {
    return this.timezones.set(req.user.sub, dto.timezone);
  }
}
