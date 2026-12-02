/**
 * Date Plan Controller (T-071)
 *
 * Shared evenings, date plans and the user's own check-in, under a conversation. The service
 * answers 404 for anyone who is not a participant (and for blocked pairs) and 409
 * CONVERSATION_CLOSED for a conversation that was closed kindly.
 *
 * @module Communication/DatePlanner
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../../identity/types/authenticated-request';
import { ChatGateway } from '../gateways/chat.gateway';
import { DatePlanChange, DatePlanService } from '../services/date-plan.service';
import type { DatePlanPushKind } from '../../notifications/notification-content';
import { CancelDatePlanDto, ProposeDatePlanDto, SetAvailabilityDto, SetCheckInDto } from '../dto';

@ApiTags('Chat')
@Controller('chat/conversations/:conversationId')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiParam({ name: 'conversationId', description: 'Conversation UUID' })
export class DatePlanController {
  private readonly logger = new Logger(DatePlanController.name);

  constructor(
    private readonly datePlans: DatePlanService,
    private readonly gateway: ChatGateway
  ) {}

  @Put('availability')
  @ApiOperation({ summary: 'Replace my free evenings (1-7 days, today .. today + 14)' })
  @ApiResponse({ status: 200, description: '{ myDates, overlap }; never the other set' })
  setAvailability(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: SetAvailabilityDto
  ) {
    return this.datePlans.setAvailability(req.user.sub, conversationId, dto.dates);
  }

  @Get('availability')
  @ApiOperation({ summary: 'My free evenings and the days we are both free' })
  @ApiResponse({ status: 200, description: '{ myDates, overlap }' })
  getAvailability(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.datePlans.getAvailability(req.user.sub, conversationId);
  }

  @Get('date-plan')
  @ApiOperation({ summary: 'The current date plan (last 14 days), with my own check-in only' })
  @ApiResponse({ status: 200, description: '{ plan } (plan is null when there is none)' })
  async getPlan(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return { plan: await this.datePlans.getCurrentPlan(req.user.sub, conversationId) };
  }

  @Post('date-plan')
  @ApiOperation({ summary: 'Propose a date on a day we are both free; replaces an open plan' })
  @ApiResponse({ status: 201, description: '{ plan, message }' })
  async propose(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: ProposeDatePlanDto
  ) {
    return this.publish(
      await this.datePlans.propose(req.user.sub, conversationId, dto),
      'proposed'
    );
  }

  @Post('date-plan/:planId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a proposal (only the other person)' })
  async accept(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string
  ) {
    return this.publish(
      await this.datePlans.accept(req.user.sub, conversationId, planId),
      'accepted'
    );
  }

  @Post('date-plan/:planId/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Decline a proposal (only the other person)' })
  async decline(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string
  ) {
    return this.publish(
      await this.datePlans.decline(req.user.sub, conversationId, planId),
      'declined'
    );
  }

  @Post('date-plan/:planId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a proposed or confirmed plan (either person)' })
  async cancel(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: CancelDatePlanDto
  ) {
    return this.publish(
      await this.datePlans.cancel(req.user.sub, conversationId, planId, dto.reasonKey),
      'cancelled'
    );
  }

  @Put('date-plan/:planId/check-in')
  @ApiOperation({ summary: 'Ask for one "how is your date going?" push at this time (mine only)' })
  async setCheckIn(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: SetCheckInDto
  ) {
    return {
      plan: await this.datePlans.setCheckIn(req.user.sub, conversationId, planId, dto.at),
    };
  }

  @Delete('date-plan/:planId/check-in')
  @ApiOperation({ summary: 'Remove my check-in' })
  async removeCheckIn(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string
  ) {
    return { plan: await this.datePlans.removeCheckIn(req.user.sub, conversationId, planId) };
  }

  /**
   * Tell both participants over the socket, push the other one if they are away, then return the
   * result to the caller. The push is fire-and-forget.
   */
  private publish(change: DatePlanChange, kind: DatePlanPushKind) {
    const { participantIds, actorId, ...result } = change;
    this.gateway.emitDatePlanUpdated(
      { conversationId: result.plan.conversationId, plan: result.plan, message: result.message },
      participantIds
    );
    this.pushInBackground({
      conversationId: result.plan.conversationId,
      planId: result.plan.id,
      kind,
      actorId,
    });
    return result;
  }

  /** The gateway never throws; this also covers a rejection or throw it did not expect. */
  private pushInBackground(event: Parameters<ChatGateway['pushDatePlanChange']>[0]): void {
    try {
      void Promise.resolve(this.gateway.pushDatePlanChange(event)).catch((error: unknown) =>
        this.logPushFailure(error)
      );
    } catch (error) {
      this.logPushFailure(error);
    }
  }

  private logPushFailure(error: unknown): void {
    this.logger.warn(`Date-plan push failed: ${error instanceof Error ? error.name : 'error'}`);
  }
}
