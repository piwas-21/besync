/**
 * Date Plan Controller (T-071): shared evenings, date plans and the user's own check-in. The service
 * answers 404 for non-participants (and blocked pairs), 409 CONVERSATION_CLOSED for a closed chat.
 *
 * @module Communication/DatePlanner
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../../identity/types/authenticated-request';
import { ChatGateway } from '../gateways/chat.gateway';
import { DatePlanService } from '../services/date-plan.service';
import { DatePlanPublisher } from './date-plan.controller.publisher';
import * as docs from './date-plan.controller.docs';
import { CancelDatePlanDto, ProposeDatePlanDto, SetAvailabilityDto, SetCheckInDto } from '../dto';

@ApiTags('Chat')
@Controller('chat/conversations/:conversationId')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiParam({ name: 'conversationId', description: 'Conversation UUID' })
export class DatePlanController {
  private readonly logger = new Logger(DatePlanController.name);
  private readonly publisher: DatePlanPublisher;

  constructor(
    private readonly datePlans: DatePlanService,
    gateway: ChatGateway
  ) {
    this.publisher = new DatePlanPublisher(gateway, this.logger);
  }

  @Put('availability')
  @docs.docSetAvailability()
  setAvailability(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: SetAvailabilityDto
  ) {
    return this.datePlans.setAvailability(req.user.sub, conversationId, dto.dates);
  }

  @Get('availability')
  @docs.docGetAvailability()
  getAvailability(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return this.datePlans.getAvailability(req.user.sub, conversationId);
  }

  @Get('date-plan')
  @docs.docGetPlan()
  async getPlan(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string
  ) {
    return { plan: await this.datePlans.getCurrentPlan(req.user.sub, conversationId) };
  }

  @Post('date-plan')
  @docs.docPropose()
  async propose(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: ProposeDatePlanDto
  ) {
    return this.publisher.publish(
      await this.datePlans.propose(req.user.sub, conversationId, dto),
      'proposed'
    );
  }

  @Post('date-plan/:planId/accept')
  @docs.docAccept()
  async accept(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string
  ) {
    return this.publisher.publish(
      await this.datePlans.accept(req.user.sub, conversationId, planId),
      'accepted'
    );
  }

  @Post('date-plan/:planId/decline')
  @docs.docDecline()
  async decline(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string
  ) {
    return this.publisher.publish(
      await this.datePlans.decline(req.user.sub, conversationId, planId),
      'declined'
    );
  }

  @Post('date-plan/:planId/cancel')
  @docs.docCancel()
  async cancel(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: CancelDatePlanDto
  ) {
    return this.publisher.publish(
      await this.datePlans.cancel(req.user.sub, conversationId, planId, dto.reasonKey),
      'cancelled'
    );
  }

  @Put('date-plan/:planId/check-in')
  @docs.docSetCheckIn()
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
  @docs.docRemoveCheckIn()
  async removeCheckIn(
    @Request() req: AuthenticatedRequest,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('planId', ParseUUIDPipe) planId: string
  ) {
    return { plan: await this.datePlans.removeCheckIn(req.user.sub, conversationId, planId) };
  }
}
