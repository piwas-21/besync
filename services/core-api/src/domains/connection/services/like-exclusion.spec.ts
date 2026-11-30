import { activeLikeWhere } from './like-exclusion';

describe('like-exclusion', () => {
  it('builds the where for feed (no target) and undo (with target) from one day start', () => {
    const start = new Date('2026-06-10T00:00:00Z');
    expect(activeLikeWhere('v', start)).toEqual({ fromUserId: 'v', createdAt: { gte: start } });
    expect(activeLikeWhere('v', start, 't')).toEqual({
      fromUserId: 'v',
      toUserId: 't',
      createdAt: { gte: start },
    });
  });
});
