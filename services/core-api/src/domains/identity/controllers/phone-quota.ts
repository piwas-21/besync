/**
 * Per-number OTP send quota used by PhoneController.
 *
 * @module PhoneController
 */

import { ThrottlerException } from '@nestjs/throttler';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import {
  OTP_PHONE_GLOBAL_LIMIT,
  OTP_PHONE_USER_LIMIT,
  OTP_SEND_RATE_LIMIT,
} from '../../safety/guards/user-throttler.guard';

/**
 * Two per-number limits: one account towards one number (3 / 10 min) and a
 * higher ceiling for the number across everyone (10 / 10 min).
 *
 * What this does and does not protect: the per-user limit (3 / 10 min in
 * total) means one account can never exhaust the ceiling, so a single
 * attacker cannot lock a number out. The ceiling still bounds SMS spend on a
 * number, but it is NOT lockout-proof: four or more colluding accounts can
 * exhaust it for a 10-minute window. Account-creation friction is the real
 * defence against that.
 *
 * Returns a function that gives both hits back (used when no code was sent).
 */
export async function consumePhoneQuota(
  windows: SlidingWindowService,
  userId: string,
  phoneNumber: string
): Promise<() => Promise<void>> {
  const userKey = `${OTP_SEND_RATE_LIMIT.name}:user-phone:${userId}:${phoneNumber}`;
  const globalKey = `${OTP_SEND_RATE_LIMIT.name}:phone:${phoneNumber}`;

  const perUserPhone = await windows.tryConsume(
    userKey,
    OTP_PHONE_USER_LIMIT.limit,
    OTP_PHONE_USER_LIMIT.ttl
  );
  if (!perUserPhone.allowed) {
    throw new ThrottlerException();
  }

  const global = await windows.tryConsume(
    globalKey,
    OTP_PHONE_GLOBAL_LIMIT.limit,
    OTP_PHONE_GLOBAL_LIMIT.ttl
  );
  if (!global.allowed) {
    // This request is refused, so it must not use up the user's own quota
    await windows.refund(userKey, perUserPhone.token as string);
    throw new ThrottlerException();
  }

  return async () => {
    await windows.refund(userKey, perUserPhone.token as string);
    await windows.refund(globalKey, global.token as string);
  };
}
