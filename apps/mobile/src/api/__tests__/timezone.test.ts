const mockPut = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: { put: (...args: unknown[]) => mockPut(...args) },
}));

import { timezoneApi } from '../timezone';

beforeEach(() => jest.clearAllMocks());

describe('timezoneApi', () => {
  it('PUTs the zone to /profile/timezone and returns the stored state', async () => {
    mockPut.mockResolvedValue({ data: { timezone: 'Europe/Amsterdam', changed: true } });
    await expect(timezoneApi.set('Europe/Amsterdam')).resolves.toEqual({
      timezone: 'Europe/Amsterdam',
      changed: true,
    });
    expect(mockPut).toHaveBeenCalledWith('/profile/timezone', { timezone: 'Europe/Amsterdam' });
  });
});
