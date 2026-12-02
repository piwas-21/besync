/**
 * RevenueCatWebhookGuard - shared secret in the Authorization header (constant time).
 */

import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { RevenueCatWebhookGuard } from './revenuecat-webhook.guard';

const SECRET = 'whsec_test_secret_value';

const ctx = (headers: Record<string, unknown>) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ headers }) }) }) as unknown as ExecutionContext;

const guardWith = (secret?: string) => new RevenueCatWebhookGuard({ get: () => secret } as any);

describe('RevenueCatWebhookGuard', () => {
  it('allows the exact shared secret', () => {
    expect(guardWith(SECRET).canActivate(ctx({ authorization: SECRET }))).toBe(true);
  });

  it('allows a "Bearer ..." secret when that is what is configured', () => {
    const guard = guardWith(`Bearer ${SECRET}`);
    expect(guard.canActivate(ctx({ authorization: `Bearer ${SECRET}` }))).toBe(true);
  });

  it.each([
    ['missing header', {}],
    ['empty header', { authorization: '' }],
    ['wrong secret', { authorization: 'nope' }],
    ['same prefix, longer', { authorization: `${SECRET}x` }],
    ['same prefix, shorter', { authorization: SECRET.slice(0, -1) }],
    ['different case', { authorization: SECRET.toUpperCase() }],
    ['array header', { authorization: [SECRET, SECRET] }],
  ])('rejects %s with 401', (_label, headers) => {
    expect(() => guardWith(SECRET).canActivate(ctx(headers))).toThrow(UnauthorizedException);
  });

  it.each([undefined, ''])('fails closed (401) when REVENUECAT_WEBHOOK_AUTH is %p', (secret) => {
    expect(() => guardWith(secret).canActivate(ctx({ authorization: 'anything' }))).toThrow(
      UnauthorizedException
    );
    expect(() => guardWith(secret).canActivate(ctx({ authorization: '' }))).toThrow(
      UnauthorizedException
    );
  });
});
