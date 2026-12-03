import type { DatePlan } from '../../api/datePlan';
import { mapDatePlanError, withOwnCheckIn } from '../datePlanModel';

const plan = (id: string, extra: Partial<DatePlan> = {}) => ({ id, state: 'PROPOSED', ...extra }) as DatePlan;

describe('withOwnCheckIn', () => {
  it('keeps our check-in for the same plan', () => {
    const checkIn = { at: '2026-12-05T19:00:00.000Z' } as unknown as DatePlan['checkIn'];
    expect(withOwnCheckIn(plan('p1', { state: 'ACCEPTED' } as Partial<DatePlan>), plan('p1', { checkIn }))).toMatchObject({
      id: 'p1',
      state: 'ACCEPTED',
      checkIn,
    });
  });

  it('takes the incoming plan as is for another plan or without a check-in', () => {
    const incoming = plan('p2');
    expect(withOwnCheckIn(incoming, plan('p1', { checkIn: {} as DatePlan['checkIn'] }))).toBe(incoming);
    expect(withOwnCheckIn(incoming, null)).toBe(incoming);
  });
});

describe('mapDatePlanError', () => {
  it('maps codes and statuses to error keys', () => {
    const err = (code: string | undefined, status: number) => ({ response: { status, data: { code } } });
    expect(mapDatePlanError(err('AVAILABILITY_DATE_LIMIT', 429))).toBe('availability_date_limit');
    expect(mapDatePlanError(err(undefined, 429))).toBe('availability_limit');
    expect(mapDatePlanError(err('DATE_PLAN_NOT_OPEN', 409))).toBe('plan_not_open');
    expect(mapDatePlanError(new Error('offline'))).toBe('unknown');
  });
});
