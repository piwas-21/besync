import { ThrottlerException } from '@nestjs/throttler';
import type { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  OTP_PHONE_GLOBAL_LIMIT,
  OTP_PHONE_USER_LIMIT,
  OTP_SEND_RATE_LIMIT,
} from '../../safety/guards/user-throttler.guard';
import { consumePhoneQuota } from './phone-quota';

describe('consumePhoneQuota', () => {
  const userKey = `${OTP_SEND_RATE_LIMIT.name}:user-phone:u1:+31600000000`;
  const globalKey = `${OTP_SEND_RATE_LIMIT.name}:phone:+31600000000`;

  const build = (results: { allowed: boolean; token?: string }[]) => {
    const tryConsume = jest.fn();
    results.forEach((r) => tryConsume.mockResolvedValueOnce(r));
    const refund = jest.fn().mockResolvedValue(undefined);
    return {
      windows: { tryConsume, refund } as unknown as SlidingWindowService,
      tryConsume,
      refund,
    };
  };

  it('consumes the per-user and the global window and returns a refund of both', async () => {
    const { windows, tryConsume, refund } = build([
      { allowed: true, token: 't-user' },
      { allowed: true, token: 't-global' },
    ]);

    const giveBack = await consumePhoneQuota(windows, 'u1', '+31600000000');

    expect(tryConsume).toHaveBeenNthCalledWith(
      1,
      userKey,
      OTP_PHONE_USER_LIMIT.limit,
      OTP_PHONE_USER_LIMIT.ttl
    );
    expect(tryConsume).toHaveBeenNthCalledWith(
      2,
      globalKey,
      OTP_PHONE_GLOBAL_LIMIT.limit,
      OTP_PHONE_GLOBAL_LIMIT.ttl
    );
    expect(refund).not.toHaveBeenCalled();

    await giveBack();
    expect(refund).toHaveBeenCalledWith(userKey, 't-user');
    expect(refund).toHaveBeenCalledWith(globalKey, 't-global');
  });

  it('throws without touching the global window when the per-user window is full', async () => {
    const { windows, tryConsume, refund } = build([{ allowed: false }]);

    await expect(consumePhoneQuota(windows, 'u1', '+31600000000')).rejects.toBeInstanceOf(
      ThrottlerException
    );
    expect(tryConsume).toHaveBeenCalledTimes(1);
    expect(refund).not.toHaveBeenCalled();
  });

  it('refunds the per-user hit when the global ceiling refuses the request', async () => {
    const { windows, refund } = build([{ allowed: true, token: 't-user' }, { allowed: false }]);

    await expect(consumePhoneQuota(windows, 'u1', '+31600000000')).rejects.toBeInstanceOf(
      ThrottlerException
    );
    expect(refund).toHaveBeenCalledTimes(1);
    expect(refund).toHaveBeenCalledWith(userKey, 't-user');
  });
});
