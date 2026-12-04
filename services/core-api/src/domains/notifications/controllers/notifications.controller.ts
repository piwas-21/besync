/**
 * Notifications Controller
 *
 * Device-token registration and notification preferences. JWT on every route.
 *
 * @module Notifications
 */

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { CurrentUser } from '../../identity/decorators/current-user.decorator';
import { NotificationSettingsService } from '../services/notification-settings.service';
import {
  EXPO_PUSH_TOKEN_REGEX,
  RegisterDeviceDto,
  UnregisterDeviceDto,
  UpdateNotificationPreferencesDto,
} from '../dto/notifications.dto';

@ApiTags('Notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class NotificationsController {
  constructor(private readonly settings: NotificationSettingsService) {}

  @Post('devices')
  @ApiOperation({ summary: 'Register this device for push (upsert; moves the token to me)' })
  registerDevice(@CurrentUser('id') userId: string, @Body() dto: RegisterDeviceDto) {
    return this.settings.registerDevice(userId, dto);
  }

  // POST with a body, not DELETE /devices/:token: the push token stays out of the URL (access logs).
  @Post('devices/unregister')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unregister one of my devices (own tokens only)' })
  async removeDevice(
    @CurrentUser('id') userId: string,
    @Body() dto: UnregisterDeviceDto
  ): Promise<void> {
    await this.settings.removeDevice(userId, dto.token);
  }

  /**
   * @deprecated Old app builds still call this. The token is in the URL (access logs), so new
   * builds use POST devices/unregister. Remove one release after the new mobile build ships.
   * No route conflict with POST devices/unregister: the HTTP methods differ.
   */
  @Delete('devices/:token')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Unregister one of my devices (deprecated: use POST devices/unregister)',
    deprecated: true,
  })
  async removeDeviceByPath(
    @CurrentUser('id') userId: string,
    @Param('token') token: string
  ): Promise<void> {
    if (token.length > 255 || !EXPO_PUSH_TOKEN_REGEX.test(token)) {
      throw new BadRequestException('token must be an Expo push token');
    }
    await this.settings.removeDevice(userId, token);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get my notification preferences' })
  getPreferences(@CurrentUser('id') userId: string) {
    return this.settings.getPreferences(userId);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Update my notification preferences' })
  updatePreferences(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateNotificationPreferencesDto
  ) {
    return this.settings.updatePreferences(userId, dto);
  }
}
