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
