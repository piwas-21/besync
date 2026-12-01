import {
  clearDismissals,
  clearLegacyDismissals,
  dismissalsKey,
  LEGACY_DISMISSALS_KEY,
  loadDismissals,
  saveDismissal,
} from '../dismissalStore';

const mockStore = new Map<string, string>();
const mockGet = jest.fn(async (key: string) => mockStore.get(key) ?? null);
const mockSet = jest.fn(async (key: string, value: string) => {
  mockStore.set(key, value);
});
const mockDelete = jest.fn(async (key: string) => {
  mockStore.delete(key);
});
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: (...a: [string]) => mockGet(...a),
    setItem: (...a: [string, string]) => mockSet(...a),
    deleteItem: (...a: [string]) => mockDelete(...a),
  },
}));

beforeEach(() => {
  mockStore.clear();
  mockGet.mockClear();
  mockSet.mockClear();
  mockDelete.mockClear();
});

describe('dismissal store', () => {
  it('starts empty', async () => {
    expect(await loadDismissals('u1')).toEqual({});
  });

  it('saves a dismissal and reads it back without mutating the previous map', async () => {
    const before = {};
    const after = await saveDismissal('u1', before, 'interests', 1234);
    expect(after).toEqual({ interests: 1234 });
    expect(before).toEqual({});
    expect(await loadDismissals('u1')).toEqual({ interests: 1234 });
  });

  it('keeps other items when one is dismissed', async () => {
    const first = await saveDismissal('u1', {}, 'interests', 1);
    await saveDismissal('u1', first, 'languages', 2);
    expect(await loadDismissals('u1')).toEqual({ interests: 1, languages: 2 });
  });

  it('keeps one map per account: user B never sees user A', async () => {
    await saveDismissal('userA', {}, 'bio', 7);
    expect(await loadDismissals('userB')).toEqual({});
    expect(mockStore.has(dismissalsKey('userA'))).toBe(true);
    expect(dismissalsKey('userA')).not.toBe(dismissalsKey('userB'));
  });

  it('sanitises the user id in the key', () => {
    expect(dismissalsKey('a/b c')).toBe(`${LEGACY_DISMISSALS_KEY}.a_b_c`);
  });

  it('never reads the legacy device-wide key', async () => {
    mockStore.set(LEGACY_DISMISSALS_KEY, JSON.stringify({ bio: 1 }));
    expect(await loadDismissals('u1')).toEqual({});
  });

  it('clears one user and the legacy key', async () => {
    await saveDismissal('u1', {}, 'bio', 1);
    await saveDismissal('u2', {}, 'bio', 1);
    mockStore.set(LEGACY_DISMISSALS_KEY, '{}');
    await clearDismissals('u1');
    await clearLegacyDismissals();
    expect(mockStore.has(dismissalsKey('u1'))).toBe(false);
    expect(mockStore.has(dismissalsKey('u2'))).toBe(true);
    expect(mockStore.has(LEGACY_DISMISSALS_KEY)).toBe(false);
  });

  it('reads as not dismissed when storage throws or holds garbage', async () => {
    mockGet.mockRejectedValueOnce(new Error('keychain locked'));
    expect(await loadDismissals('u1')).toEqual({});
    mockStore.set(dismissalsKey('u1'), '{not json');
    expect(await loadDismissals('u1')).toEqual({});
    mockStore.set(dismissalsKey('u1'), '[1,2]');
    expect(await loadDismissals('u1')).toEqual({});
  });

  it('survives a failed write and a failed delete', async () => {
    mockSet.mockRejectedValueOnce(new Error('full'));
    await expect(saveDismissal('u1', {}, 'bio', 5)).resolves.toEqual({ bio: 5 });
    mockDelete.mockRejectedValueOnce(new Error('locked'));
    await expect(clearDismissals('u1')).resolves.toBeUndefined();
    mockDelete.mockRejectedValueOnce(new Error('locked'));
    await expect(clearLegacyDismissals()).resolves.toBeUndefined();
  });
});
