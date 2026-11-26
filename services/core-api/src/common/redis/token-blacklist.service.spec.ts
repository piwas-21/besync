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
      expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/blacklist check skipped.*tokenVersion/i));
    });

    it('logs an ERROR when a token could not be blacklisted at logout', async () => {
      await service.blacklistToken('j1', 900);
      expect(redis.set).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalled();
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
