import { UserTimezoneController } from './user-timezone.controller';

describe('UserTimezoneController', () => {
  const service = { set: jest.fn() };
  const controller = new UserTimezoneController(service as never);

  beforeEach(() => jest.clearAllMocks());

  it('sets the timezone for the authenticated user only', async () => {
    service.set.mockResolvedValue({ timezone: 'Europe/Amsterdam', changed: true });

    const result = await controller.set(
      { user: { sub: 'user-1' } } as never,
      { timezone: 'Europe/Amsterdam' } as never
    );

    expect(service.set).toHaveBeenCalledWith('user-1', 'Europe/Amsterdam');
    expect(result).toEqual({ timezone: 'Europe/Amsterdam', changed: true });
  });

  it('passes through the stored zone when the change was ignored', async () => {
    service.set.mockResolvedValue({ timezone: 'Europe/Amsterdam', changed: false });

    await expect(
      controller.set({ user: { sub: 'user-1' } } as never, { timezone: 'Asia/Tokyo' } as never)
    ).resolves.toEqual({ timezone: 'Europe/Amsterdam', changed: false });
  });
});
