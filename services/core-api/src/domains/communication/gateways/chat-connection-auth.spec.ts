import { ChatConnectionAuth } from './chat-connection-auth';

function build(overrides: {
  payload?: Record<string, unknown>;
  blacklisted?: boolean;
  familyRevoked?: boolean;
  active?: boolean;
  current?: boolean;
}) {
  const payload = overrides.payload ?? { sub: 'u1', jti: 'j1', fid: 'f1', tv: 3, sid: 's1' };
  const jwt = { verify: jest.fn().mockReturnValue(payload) };
  const blacklist = {
    isBlacklisted: jest.fn().mockResolvedValue(overrides.blacklisted ?? false),
    isFamilyRevoked: jest.fn().mockResolvedValue(overrides.familyRevoked ?? false),
  };
  const chat = { isAccountActive: jest.fn().mockResolvedValue(overrides.active ?? true) };
  const auth = { isSessionCurrent: jest.fn().mockResolvedValue(overrides.current ?? true) };
  const subject = new ChatConnectionAuth(
    jwt as never,
    blacklist as never,
    chat as never,
    auth as never
  );
  return { subject, jwt, blacklist, chat, auth };
}

describe('ChatConnectionAuth.verify', () => {
  it('returns the user and session id for a valid token', async () => {
    const { subject, auth } = build({});
    await expect(subject.verify('t')).resolves.toEqual({ userId: 'u1', sid: 's1' });
    expect(auth.isSessionCurrent).toHaveBeenCalledWith('u1', 3);
  });

  it('rejects a blacklisted token before any other check', async () => {
    const { subject, chat } = build({ blacklisted: true });
    await expect(subject.verify('t')).resolves.toEqual({ rejected: 'Token has been revoked' });
    expect(chat.isAccountActive).not.toHaveBeenCalled();
  });

  it('rejects a revoked token family', async () => {
    const { subject } = build({ familyRevoked: true });
    await expect(subject.verify('t')).resolves.toEqual({ rejected: 'Session has been revoked' });
  });

  it('rejects an inactive account', async () => {
    const { subject } = build({ active: false });
    await expect(subject.verify('t')).resolves.toEqual({ rejected: 'Account is not active' });
  });

  it('rejects a stale token version', async () => {
    const { subject } = build({ current: false });
    await expect(subject.verify('t')).resolves.toEqual({ rejected: 'Session has been revoked' });
  });

  it('skips the blacklist lookups when the token has no jti or fid', async () => {
    const { subject, blacklist } = build({ payload: { sub: 'u2', tv: 1 } });
    await expect(subject.verify('t')).resolves.toEqual({ userId: 'u2', sid: undefined });
    expect(blacklist.isBlacklisted).not.toHaveBeenCalled();
    expect(blacklist.isFamilyRevoked).not.toHaveBeenCalled();
  });

  it('lets a verification error propagate to the caller', async () => {
    const { subject, jwt } = build({});
    jwt.verify.mockImplementation(() => {
      throw new Error('jwt expired');
    });
    await expect(subject.verify('t')).rejects.toThrow('jwt expired');
  });
});
