import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';
import { SocialNonceAuthGuard } from './social-nonce-auth.guard';

const contextWith = (body: unknown) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ body }) }) }) as unknown as ExecutionContext;

describe('SocialNonceAuthGuard', () => {
  const jwtGuard = { canActivate: jest.fn() };
  let guard: SocialNonceAuthGuard;

  beforeEach(() => {
    jest.resetAllMocks();
    guard = new SocialNonceAuthGuard(jwtGuard as unknown as JwtAuthGuard);
  });

  it('lets the login purpose through without checking a token', () => {
    expect(guard.canActivate(contextWith({ purpose: 'login' }))).toBe(true);
    expect(jwtGuard.canActivate).not.toHaveBeenCalled();
  });

  it.each([{ purpose: 'link' }, { purpose: 'delete' }, { purpose: 'LOGIN' }, {}, undefined, null])(
    'sends %j through the JWT guard',
    async (body) => {
      jwtGuard.canActivate.mockResolvedValue(true);
      const context = contextWith(body);

      await expect(guard.canActivate(context)).resolves.toBe(true);

      expect(jwtGuard.canActivate).toHaveBeenCalledWith(context);
    }
  );

  it('propagates the JWT guard refusal', async () => {
    jwtGuard.canActivate.mockRejectedValue(new UnauthorizedException());

    await expect(guard.canActivate(contextWith({ purpose: 'link' }))).rejects.toThrow(
      UnauthorizedException
    );
  });
});
