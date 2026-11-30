/**
 * Likes Controller - Unit Tests (T-119 / T-125)
 */

import 'reflect-metadata';
import {
  LikesController,
  LIKES_DISMISS_RATE_LIMIT,
  LIKES_LIST_RATE_LIMIT,
  LIKES_SUMMARY_RATE_LIMIT,
} from './likes.controller';

const mockService = { getSummary: jest.fn(), getList: jest.fn(), dismiss: jest.fn() };

describe('LikesController', () => {
  let controller: LikesController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new LikesController(mockService as never);
  });

  it('A1: summary passes the premium flag through (false when absent)', async () => {
    mockService.getSummary.mockResolvedValue({ count: 0, identityVisible: false, items: [] });

    await controller.summary({ user: { sub: 'u1' } } as never);
    await controller.summary({ user: { sub: 'u2', isPremium: true } } as never);

    expect(mockService.getSummary).toHaveBeenNthCalledWith(1, 'u1', false);
    expect(mockService.getSummary).toHaveBeenNthCalledWith(2, 'u2', true);
  });

  it('A3: refuses the list without Premium (403 PREMIUM_REQUIRED)', async () => {
    await expect(
      controller.list({ user: { sub: 'u', isPremium: false } } as never)
    ).rejects.toMatchObject({
      response: { code: 'PREMIUM_REQUIRED' },
    });
    expect(mockService.getList).not.toHaveBeenCalled();
  });

  it('A3: lists for Premium', async () => {
    mockService.getList.mockResolvedValue({ likes: [] });

    await controller.list({ user: { sub: 'u1', isPremium: true } } as never);

    expect(mockService.getList).toHaveBeenCalledWith('u1');
  });

  it('dismiss: 403 PREMIUM_REQUIRED for free callers, nothing written', async () => {
    await expect(
      controller.dismiss({ user: { sub: 'u' } } as never, 'like-1')
    ).rejects.toMatchObject({ response: { code: 'PREMIUM_REQUIRED' } });
    expect(mockService.dismiss).not.toHaveBeenCalled();
  });

  it('dismiss: Premium dismisses and gets no body (204)', async () => {
    mockService.dismiss.mockResolvedValue(undefined);

    const result = await controller.dismiss(
      { user: { sub: 'u1', isPremium: true } } as never,
      'l1'
    );

    expect(result).toBeUndefined();
    expect(mockService.dismiss).toHaveBeenCalledWith('u1', 'l1');
    expect(Reflect.getMetadata('user-rate-limit', LikesController.prototype.dismiss)).toBe(
      LIKES_DISMISS_RATE_LIMIT
    );
    expect(Reflect.getMetadata('__httpCode__', LikesController.prototype.dismiss)).toBe(204);
  });

  it('A4: both endpoints carry their own per-user rate limit', () => {
    expect(LIKES_SUMMARY_RATE_LIMIT).toMatchObject({ limit: 60, ttl: 60_000 });
    expect(LIKES_LIST_RATE_LIMIT).toMatchObject({ limit: 30, ttl: 60_000 });
    expect(LIKES_SUMMARY_RATE_LIMIT.name).not.toBe(LIKES_LIST_RATE_LIMIT.name);
    const proto = LikesController.prototype;
    expect(Reflect.getMetadata('user-rate-limit', proto.summary)).toBe(LIKES_SUMMARY_RATE_LIMIT);
    expect(Reflect.getMetadata('user-rate-limit', proto.list)).toBe(LIKES_LIST_RATE_LIMIT);
  });
});
