/**
 * T-074 AC8 (last clause): cancellations that are not a user action (block, close, cancelForPair)
 * stay silent. No DATE_PLAN push is built, sent or asked for.
 */

import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';
import { SafetyEventsService } from '../../safety/services/safety-events.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { ChatGateway } from '../gateways/chat.gateway';
import { AvailabilityDateCap } from '../date-planner/availability-date-cap.service';
import { cancelOpenDatePlans } from '../date-planner/cancel-open-plans';
import { DatePlanService } from './date-plan.service';
import { CONV, ME, OTHER, createPlannerHarness, planRow } from './date-plan.test-harness';

function build() {
  const harness = createPlannerHarness();
  const events = new SafetyEventsService();
  const redis = createMockRedisService();
  const service = new DatePlanService(
    harness.prisma as never,
    events,
    new SlidingWindowService(redis),
    new AvailabilityDateCap(redis)
  );
  service.onModuleInit();
  return { ...harness, service, events };
}

describe('silent cancellations send no DATE_PLAN push', () => {
  const spies = () => [
    jest.spyOn(NotificationsService.prototype, 'notifyDatePlan'),
    jest.spyOn(NotificationsService.prototype, 'send'),
    jest.spyOn(ChatGateway.prototype, 'pushDatePlanChange'),
  ];

  afterEach(() => jest.restoreAllMocks());

  it('a block cancels the open plan and pushes nothing', async () => {
    const h = build();
    const calls = spies();
    const open = h.plans.add(planRow({ state: 'PROPOSED' }));

    h.events.emitUserBlocked({ blockerUserId: OTHER, blockedUserId: ME } as never);
    await new Promise((resolve) => setImmediate(resolve));

    expect(open.state).toBe('CANCELLED');
    calls.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('cancelForPair pushes nothing', async () => {
    const h = build();
    const calls = spies();
    const open = h.plans.add(planRow({ state: 'CONFIRMED' }));

    await h.service.cancelForPair(ME, OTHER);

    expect(open.state).toBe('CANCELLED');
    calls.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('closing the conversation (cancelOpenDatePlans) pushes nothing', async () => {
    const h = build();
    const calls = spies();
    const open = h.plans.add(planRow({ state: 'PROPOSED' }));

    await cancelOpenDatePlans(h.prisma as never, { conversationId: CONV });

    expect(open.state).toBe('CANCELLED');
    calls.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });
});
