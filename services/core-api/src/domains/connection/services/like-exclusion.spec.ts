import { activeLikeWhere, likeExclusionStart } from './like-exclusion';

describe('like-exclusion', () => {
  it('starts at local midnight of the given day', () => {
    const now = new Date(2026, 5, 10, 15, 30, 45, 123);
    expect(likeExclusionStart(now)).toEqual(new Date(2026, 5, 10, 0, 0, 0, 0));
  });

  it('does not mutate its input', () => {
    const now = new Date(2026, 5, 10, 15, 30);
    likeExclusionStart(now);
    expect(now.getHours()).toBe(15);
  });

  it('builds the where for feed (no target) and undo (with target) from one start', () => {
    const now = new Date(2026, 5, 10, 15, 30);
    const start = new Date(2026, 5, 10, 0, 0, 0, 0);
    expect(activeLikeWhere('v', now)).toEqual({ fromUserId: 'v', createdAt: { gte: start } });
    expect(activeLikeWhere('v', now, 't')).toEqual({
      fromUserId: 'v',
      toUserId: 't',
      createdAt: { gte: start },
    });
  });
});
