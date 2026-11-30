import { DISMISSALS_KEY, loadDismissals, saveDismissal } from '../dismissalStore';

const mockStore = new Map<string, string>();
const mockGet = jest.fn(async (key: string) => mockStore.get(key) ?? null);
const mockSet = jest.fn(async (key: string, value: string) => {
  mockStore.set(key, value);
});
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: (...a: [string]) => mockGet(...a),
    setItem: (...a: [string, string]) => mockSet(...a),
  },
}));

beforeEach(() => {
  mockStore.clear();
  mockGet.mockClear();
  mockSet.mockClear();
});

describe('dismissal store', () => {
  it('starts empty', async () => {
    expect(await loadDismissals()).toEqual({});
  });

  it('saves a dismissal and reads it back without mutating the previous map', async () => {
    const before = {};
    const after = await saveDismissal(before, 'interests', 1234);
    expect(after).toEqual({ interests: 1234 });
    expect(before).toEqual({});
    expect(await loadDismissals()).toEqual({ interests: 1234 });
  });

  it('keeps other items when one is dismissed', async () => {
    const first = await saveDismissal({}, 'interests', 1);
    await saveDismissal(first, 'languages', 2);
    expect(await loadDismissals()).toEqual({ interests: 1, languages: 2 });
  });

  it('reads as not dismissed when storage throws or holds garbage', async () => {
    mockGet.mockRejectedValueOnce(new Error('keychain locked'));
    expect(await loadDismissals()).toEqual({});
    mockStore.set(DISMISSALS_KEY, '{not json');
    expect(await loadDismissals()).toEqual({});
    mockStore.set(DISMISSALS_KEY, '[1,2]');
    expect(await loadDismissals()).toEqual({});
  });

  it('survives a failed write and still returns the new map', async () => {
    mockSet.mockRejectedValueOnce(new Error('full'));
    await expect(saveDismissal({}, 'bio', 5)).resolves.toEqual({ bio: 5 });
  });
});
