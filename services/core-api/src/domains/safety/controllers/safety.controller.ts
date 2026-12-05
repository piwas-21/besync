/**
 * Safety Controller
 *
 * User-facing block/report endpoints and admin moderation queue.
 *
 * @module Safety
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { REPORT_RATE_LIMIT, UserRateLimit } from '../guards/user-throttler.guard';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { ListLimitQueryDto } from '../../../common/pagination/list-limit-query.dto';
import { CurrentUser } from '../../identity/decorators/current-user.decorator';
import { AdminGuard } from '../guards/admin.guard';
import { SafetyService } from '../services/safety.service';
import {
  CreateBlockDto,
  CreateReportDto,
  ListMyReportsQueryDto,
  ListReportsQueryDto,
  UpdateReportDto,
} from '../dto/safety.dto';

@ApiTags('Safety')
@Controller('safety')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SafetyController {
  constructor(private readonly safetyService: SafetyService) {}

  @Post('blocks')
  @ApiOperation({ summary: 'Block a user (idempotent)' })
  blockUser(@CurrentUser('id') userId: string, @Body() dto: CreateBlockDto) {
    return this.safetyService.blockUser(userId, dto);
  }

  @Delete('blocks/:blockedUserId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unblock a user' })
  async unblockUser(
    @CurrentUser('id') userId: string,
    @Param('blockedUserId', ParseUUIDPipe) blockedUserId: string
  ): Promise<void> {
    await this.safetyService.unblockUser(userId, blockedUserId);
  }

  @Get('blocks')
  @ApiOperation({ summary: 'List users I have blocked (newest first, limit default 200)' })
  listBlocks(@CurrentUser('id') userId: string, @Query() query: ListLimitQueryDto) {
    return this.safetyService.listBlocks(userId, query.limit);
  }

  @Post('reports')
  // Per-user limit (10/hour, not charged for 400/404) is enforced after JWT auth.
  @SkipThrottle({ default: true, short: true, medium: true, long: true })
  @UserRateLimit(REPORT_RATE_LIMIT)
  @ApiOperation({ summary: 'Report a user (also blocks them)' })
  createReport(@CurrentUser('id') userId: string, @Body() dto: CreateReportDto) {
    return this.safetyService.createReport(userId, dto);
  }

  @Get('reports/mine')
  @ApiOperation({ summary: 'My own reports with a user-facing status (newest first, paged)' })
  listMyReports(@CurrentUser('id') userId: string, @Query() query: ListMyReportsQueryDto) {
    return this.safetyService.listMyReports(userId, query);
  }

  @Get('admin/reports')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Moderation queue (admin)' })
  listReports(@Query() query: ListReportsQueryDto) {
    return this.safetyService.listReports(query);
  }

  @Patch('admin/reports/:id')
  @UseGuards(AdminGuard)
  @ApiOperation({ summary: 'Review a report and optionally act on the user (admin)' })
  updateReport(
    @CurrentUser('id') adminId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportDto
  ) {
    return this.safetyService.updateReport(adminId, id, dto);
  }
}
