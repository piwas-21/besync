/**
 * TokenBlacklistService - Redis outage handling (the tokenVersion check is the safety net)
 */

import { Logger } from '@nestjs/common';
import { TokenBlacklistService } from './token-blacklist.service';

describe('TokenBlacklistService', () => {
  let redis: { isConnected: jest.Mock; set: jest.Mock; exists: jest.Mock; del: jest.Mock };
  let service: TokenBlacklistService;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    redis = {
      isConnected: jest.fn().mockReturnValue(true),
      set: jest.fn().mockResolvedValue(undefined),
      exists: jest.fn().mockResolvedValue(false),
      del: jest.fn().mockResolvedValue(undefined),
    };
    service = new TokenBlacklistService(redis as any);
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => errorSpy.mockRestore());

  it('blacklists a jti for the given time', async () => {
    await service.blacklistToken('j1', 900);
    expect(redis.set).toHaveBeenCalledWith('token:blacklist:j1', '1', 900);
  });

  it('reports a blacklisted jti', async () => {
    redis.exists.mockResolvedValue(true);
    await expect(service.isBlacklisted('j1')).resolves.toBe(true);
  });

  describe('Redis down', () => {
    beforeEach(() => redis.isConnected.mockReturnValue(false));

    it('logs an ERROR (not a silent pass) when a jti check is skipped', async () => {
      await expect(service.isBlacklisted('j1')).resolves.toBe(false);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringMatching(/blacklist check skipped.*tokenVersion/i)
      );
    });

    it('logs an ERROR when a token could not be blacklisted at logout', async () => {
      await service.blacklistToken('j1', 900);
      expect(redis.set).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalled();
    });
  });

  describe('revoked families (reuse detection)', () => {
    it('records a family for the access-token TTL and reports it', async () => {
      await service.revokeFamily('fam-1', 900);
      expect(redis.set).toHaveBeenCalledWith('token:revoked-family:fam-1', '1', 900);

      redis.exists.mockResolvedValue(true);
      await expect(service.isFamilyRevoked('fam-1')).resolves.toBe(true);
      expect(redis.exists).toHaveBeenCalledWith('token:revoked-family:fam-1');
    });

    it('reports an unknown family as not revoked', async () => {
      await expect(service.isFamilyRevoked('fam-2')).resolves.toBe(false);
    });

    it('Redis down: logs an ERROR and skips (the thief access token then lives at most its TTL)', async () => {
      redis.isConnected.mockReturnValue(false);

      await expect(service.isFamilyRevoked('fam-1')).resolves.toBe(false);
      await expect(service.revokeFamily('fam-1', 900)).resolves.toBeUndefined();

      expect(redis.set).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledTimes(2);
    });

    it('a failing Redis command never throws into the request', async () => {
      redis.exists.mockRejectedValue(new Error('ECONNRESET'));
      redis.set.mockRejectedValue(new Error('ECONNRESET'));

      await expect(service.isFamilyRevoked('fam-1')).resolves.toBe(false);
      await expect(service.revokeFamily('fam-1', 900)).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('does not throw (and logs) when a Redis command fails mid-request', async () => {
    redis.exists.mockRejectedValue(new Error('ECONNRESET'));
    await expect(service.isBlacklisted('j1')).resolves.toBe(false);
    expect(errorSpy).toHaveBeenCalled();

    redis.set.mockRejectedValue(new Error('ECONNRESET'));
    await expect(service.blacklistToken('j1', 900)).resolves.toBeUndefined();
  });
});
