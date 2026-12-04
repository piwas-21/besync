/**
 * Fan-out of a date plan change (socket event, background push) for the date plan controller.
 *
 * @module Communication/DatePlanner
 */

import type { Logger } from '@nestjs/common';
import type { ChatGateway } from '../gateways/chat.gateway';
import type { DatePlanChange } from '../services/date-plan.service';
import type { DatePlanPushKind } from '../../notifications/notification-content';

export class DatePlanPublisher {
  constructor(
    private readonly gateway: ChatGateway,
    private readonly logger: Logger
  ) {}

  /**
   * Tell both participants over the socket, push the other one if they are away, then return the
   * result to the caller. The push is fire-and-forget.
   */
  publish(change: DatePlanChange, kind: DatePlanPushKind) {
    const { participantIds, actorId, ...result } = change;
    this.gateway.emitDatePlanUpdated(
      { conversationId: result.plan.conversationId, plan: result.plan, message: result.message },
      participantIds
    );
    void this.pushInBackground({
      conversationId: result.plan.conversationId,
      planId: result.plan.id,
      kind,
      actorId,
    });
    return result;
  }

  /** The gateway never throws; this also covers a rejection or throw it did not expect. */
  private async pushInBackground(
    event: Parameters<ChatGateway['pushDatePlanChange']>[0]
  ): Promise<void> {
    try {
      await this.gateway.pushDatePlanChange(event);
    } catch (error) {
      this.logPushFailure(error);
    }
  }

  private logPushFailure(error: unknown): void {
    this.logger.warn(`Date-plan push failed: ${error instanceof Error ? error.name : 'error'}`);
  }
}
