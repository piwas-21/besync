const mockGetCalendars = jest.fn();
jest.mock('expo-localization', () => ({ getCalendars: () => mockGetCalendars() }));

const mockSet = jest.fn();
jest.mock('../../api/timezone', () => ({
  timezoneApi: { set: (...a: unknown[]) => mockSet(...a) },
}));

import { deviceTimezone, syncDeviceTimezone } from '../timezoneSync';

beforeEach(() => {
  jest.clearAllMocks();
  mockGetCalendars.mockReturnValue([{ timeZone: 'Europe/Amsterdam' }]);
  mockSet.mockResolvedValue({ timezone: 'Europe/Amsterdam', changed: true });
});

describe('deviceTimezone', () => {
  it('reads the device calendar zone', () => {
    expect(deviceTimezone()).toBe('Europe/Amsterdam');
  });

  it('falls back to Intl when the calendar has no zone or throws', () => {
    const intl = Intl.DateTimeFormat().resolvedOptions().timeZone;
    mockGetCalendars.mockReturnValue([{ timeZone: null }]);
    expect(deviceTimezone()).toBe(intl);
    mockGetCalendars.mockImplementation(() => {
      throw new Error('native module missing');
    });
    expect(deviceTimezone()).toBe(intl);
  });
});

describe('syncDeviceTimezone', () => {
  it('sends the device zone to the server', async () => {
    await syncDeviceTimezone();
    expect(mockSet).toHaveBeenCalledTimes(1);
    expect(mockSet).toHaveBeenCalledWith('Europe/Amsterdam');
  });

  it('does nothing when no zone can be read', async () => {
    mockGetCalendars.mockReturnValue([{ timeZone: null }]);
    const spy = jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('no Intl');
    });
    try {
      await syncDeviceTimezone();
    } finally {
      spy.mockRestore();
    }
    expect(mockSet).not.toHaveBeenCalled();
  });

  it.each([
    ['offline', new Error('Network Error')],
    ['a 400', { response: { status: 400, data: { code: 'TIMEZONE_INVALID' } } }],
    ['a 500', { response: { status: 500 } }],
  ])('never throws on %s', async (_label, error) => {
    mockSet.mockRejectedValue(error);
    await expect(syncDeviceTimezone()).resolves.toBeUndefined();
  });

  it('a change the server ignored (200, changed false) is fine and not retried', async () => {
    mockSet.mockResolvedValue({ timezone: 'Asia/Tokyo', changed: false });
    await syncDeviceTimezone();
    expect(mockSet).toHaveBeenCalledTimes(1);
  });
});
