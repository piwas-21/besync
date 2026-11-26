import {
  emitUserBlocked,
  isUserBlocked,
  markUserUnblocked,
  resetSafetyEvents,
  subscribeUserBlocked,
} from '../safetyEvents';

beforeEach(() => resetSafetyEvents());

describe('safetyEvents', () => {
  it('notifies subscribers and records the id', () => {
    const fn = jest.fn();
    subscribeUserBlocked(fn);
    emitUserBlocked('u1');
    expect(fn).toHaveBeenCalledWith('u1');
    expect(isUserBlocked('u1')).toBe(true);
    expect(isUserBlocked('u2')).toBe(false);
    expect(isUserBlocked(null)).toBe(false);
  });

  it('stops notifying after unsubscribe', () => {
    const fn = jest.fn();
    const off = subscribeUserBlocked(fn);
    off();
    emitUserBlocked('u1');
    expect(fn).not.toHaveBeenCalled();
  });

  it('forgets an unblocked user', () => {
    emitUserBlocked('u1');
    markUserUnblocked('u1');
    expect(isUserBlocked('u1')).toBe(false);
  });
});

describe('clearBlockedUsers', () => {
  it('forgets recorded blocks but keeps subscribers', () => {
    const { emitUserBlocked, isUserBlocked, clearBlockedUsers, subscribeUserBlocked } =
      require('../safetyEvents');
    const seen: string[] = [];
    const unsubscribe = subscribeUserBlocked((id: string) => seen.push(id));
    emitUserBlocked('user-x');
    expect(isUserBlocked('user-x')).toBe(true);

    clearBlockedUsers();
    expect(isUserBlocked('user-x')).toBe(false);

    emitUserBlocked('user-y');
    expect(seen).toEqual(['user-x', 'user-y']);
    unsubscribe();
  });
});
