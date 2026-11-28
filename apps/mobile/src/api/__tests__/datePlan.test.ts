const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockDelete = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    put: (...args: unknown[]) => mockPut(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

import { datePlanApi } from '../datePlan';

const BASE = '/chat/conversations/c1';
const plan = { id: 'p1', conversationId: 'c1', state: 'PROPOSED' };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('datePlanApi', () => {
  it('reads availability', async () => {
    mockGet.mockResolvedValue({ data: { myDates: ['2026-12-05'], overlap: [] } });
    await expect(datePlanApi.getAvailability('c1')).resolves.toEqual({
      myDates: ['2026-12-05'],
      overlap: [],
    });
    expect(mockGet).toHaveBeenCalledWith(`${BASE}/availability`);
  });

  it('sets availability with PUT', async () => {
    mockPut.mockResolvedValue({ data: { myDates: ['2026-12-05'], overlap: ['2026-12-05'] } });
    await datePlanApi.setAvailability('c1', ['2026-12-05']);
    expect(mockPut).toHaveBeenCalledWith(`${BASE}/availability`, { dates: ['2026-12-05'] });
  });

  it('unwraps the plan, which may be null', async () => {
    mockGet.mockResolvedValueOnce({ data: { plan } }).mockResolvedValueOnce({ data: { plan: null } });
    await expect(datePlanApi.getPlan('c1')).resolves.toEqual(plan);
    await expect(datePlanApi.getPlan('c1')).resolves.toBeNull();
    expect(mockGet).toHaveBeenCalledWith(`${BASE}/date-plan`);
  });

  it('proposes with date, time, place and note', async () => {
    mockPost.mockResolvedValue({ data: { plan, message: { id: 'm1' } } });
    const input = { date: '2026-12-05', time: '19:30', place: 'Cafe', note: 'hi' };
    await expect(datePlanApi.propose('c1', input)).resolves.toEqual({
      plan,
      message: { id: 'm1' },
    });
    expect(mockPost).toHaveBeenCalledWith(`${BASE}/date-plan`, input);
  });

  it('accepts and declines through the plan id', async () => {
    mockPost.mockResolvedValue({ data: { plan } });
    await datePlanApi.accept('c1', 'p1');
    await datePlanApi.decline('c1', 'p1');
    expect(mockPost).toHaveBeenNthCalledWith(1, `${BASE}/date-plan/p1/accept`);
    expect(mockPost).toHaveBeenNthCalledWith(2, `${BASE}/date-plan/p1/decline`);
  });

  it('cancels with and without a reason', async () => {
    mockPost.mockResolvedValue({ data: { plan } });
    await datePlanApi.cancel('c1', 'p1', 'reschedule');
    await datePlanApi.cancel('c1', 'p1');
    expect(mockPost).toHaveBeenNthCalledWith(1, `${BASE}/date-plan/p1/cancel`, {
      reasonKey: 'reschedule',
    });
    expect(mockPost).toHaveBeenNthCalledWith(2, `${BASE}/date-plan/p1/cancel`, {});
  });

  it('sets and removes the check-in and returns the plan', async () => {
    mockPut.mockResolvedValue({ data: { plan } });
    mockDelete.mockResolvedValue({ data: { plan } });
    await expect(
      datePlanApi.setCheckIn('c1', 'p1', '2026-12-05T21:00:00+01:00')
    ).resolves.toEqual(plan);
    await expect(datePlanApi.removeCheckIn('c1', 'p1')).resolves.toEqual(plan);
    expect(mockPut).toHaveBeenCalledWith(`${BASE}/date-plan/p1/check-in`, {
      at: '2026-12-05T21:00:00+01:00',
    });
    expect(mockDelete).toHaveBeenCalledWith(`${BASE}/date-plan/p1/check-in`);
  });
});
