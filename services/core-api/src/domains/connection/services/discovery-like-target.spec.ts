import { BadRequestException, ConflictException } from '@nestjs/common';
import { assertSenderNotPaused, hasBlockBetween, resolveLikeTarget } from './discovery-like-target';
import { LIKE_TARGET_INVALID } from './discovery-service-types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = (over: Record<string, any> = {}): any => ({
  block: { findFirst: jest.fn().mockResolvedValue(null) },
  user: { findUnique: jest.fn().mockResolvedValue({ profilePausedAt: null, timezone: 'UTC' }) },
  profile: { findUnique: jest.fn().mockResolvedValue({ voiceNoteUrl: 'u' }) },
  photo: { findFirst: jest.fn().mockResolvedValue({ id: 'p' }) },
  profilePrompt: { findFirst: jest.fn().mockResolvedValue({ id: 'q' }) },
  ...over,
});

describe('hasBlockBetween', () => {
  it('checks both directions and reports the result', async () => {
    const d = db();
    expect(await hasBlockBetween(d, 'a', 'b')).toBe(false);
    expect(d.block.findFirst).toHaveBeenCalledWith({
      where: {
        OR: [
          { blockerUserId: 'a', blockedUserId: 'b' },
          { blockerUserId: 'b', blockedUserId: 'a' },
        ],
      },
      select: { id: true },
    });
    d.block.findFirst.mockResolvedValue({ id: 'x' });
    expect(await hasBlockBetween(d, 'a', 'b')).toBe(true);
  });
});

describe('assertSenderNotPaused', () => {
  it('returns the timezone of an active sender', async () => {
    expect(await assertSenderNotPaused(db(), 'a')).toEqual({ timezone: 'UTC' });
  });

  it('refuses a paused sender with 409', async () => {
    const d = db({
      user: { findUnique: jest.fn().mockResolvedValue({ profilePausedAt: new Date() }) },
    });
    await expect(assertSenderNotPaused(d, 'a')).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('resolveLikeTarget', () => {
  it('is null without a target and 400 for an id alone', async () => {
    expect(await resolveLikeTarget(db(), 'b', {})).toBeNull();
    await expect(resolveLikeTarget(db(), 'b', { targetId: 'x' })).rejects.toMatchObject({
      response: { code: LIKE_TARGET_INVALID },
    });
  });

  it('accepts a voice target only when the profile has a voice note', async () => {
    expect(await resolveLikeTarget(db(), 'b', { targetType: 'voice' })).toEqual({
      type: 'voice',
      id: null,
    });
    const d = db({ profile: { findUnique: jest.fn().mockResolvedValue({ voiceNoteUrl: null }) } });
    await expect(resolveLikeTarget(d, 'b', { targetType: 'voice' })).rejects.toBeInstanceOf(
      BadRequestException
    );
  });

  it('looks photos up on photo and prompts on profilePrompt, scoped to the liked user', async () => {
    const d = db();
    expect(await resolveLikeTarget(d, 'b', { targetType: 'photo', targetId: 'p' })).toEqual({
      type: 'photo',
      id: 'p',
    });
    expect(d.photo.findFirst).toHaveBeenCalledWith({
      where: { id: 'p', profile: { userId: 'b' } },
      select: { id: true },
    });
    await resolveLikeTarget(d, 'b', { targetType: 'prompt', targetId: 'q' });
    expect(d.profilePrompt.findFirst).toHaveBeenCalledWith({
      where: { id: 'q', profile: { userId: 'b' } },
      select: { id: true },
    });
  });

  it('is 400 when the item is not found', async () => {
    const d = db({ photo: { findFirst: jest.fn().mockResolvedValue(null) } });
    await expect(
      resolveLikeTarget(d, 'b', { targetType: 'photo', targetId: 'p' })
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
