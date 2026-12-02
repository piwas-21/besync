import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));
const mockAccountGet = jest.fn();
const mockAccountSave = jest.fn();
const mockAccountReset = jest.fn();
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getFilterSettings: (...a: unknown[]) => mockAccountGet(...a),
    saveFilterSettings: (...a: unknown[]) => mockAccountSave(...a),
    resetFilterSettings: (...a: unknown[]) => mockAccountReset(...a),
  },
}));

import { loadPendingSync, markFilterSyncPending } from '../filters/pendingSync';
import { useDiscoverFilters } from '../filters/useDiscoverFilters';

const KEYS = ['height', 'lookingFor', 'education', 'exercise', 'drinking', 'smoking', 'cannabis', 'starSign', 'interests'];
const account = (premium: boolean, filters: Record<string, unknown>, dealbreakers: string[] = [], updatedAt: string | null = 's1') => ({
  filters,
  dealbreakers,
  runOut: false,
  updatedAt,
  premiumKeys: KEYS,
  premium,
  paused: [],
});
const PENDING_KEY = 'besync.discover.filters.pending.u1';
const offline = new Error('offline');

const mount = async () => {
  const hook = renderHook(() => useDiscoverFilters('u1'));
  await waitFor(() => expect(hook.result.current.ready).toBe(true));
  return hook;
};

beforeEach(() => {
  mockStore.clear();
  mockAccountGet.mockReset();
  mockAccountSave.mockReset().mockResolvedValue({ updatedAt: 's2' });
  mockAccountReset.mockReset().mockResolvedValue(undefined);
});

describe('explicit clears survive an offline retry', () => {
  it('persists the cleared keys with the pending change and sends them again after a remount', async () => {
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    const first = await mount();
    mockAccountSave.mockRejectedValueOnce(offline);
    act(() => first.result.current.apply({ minAge: 35 }, ['smoking']));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ seq: 1, base: 's1', clear: ['smoking'] }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    first.unmount();

    mockAccountSave.mockClear();
    await mount();
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0]).toEqual([{ minAge: 35 }, ['smoking']]);
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
  });

  it('still loads a marker written before clears were stored, and retries it as a plain save', async () => {
    mockStore.set(PENDING_KEY, JSON.stringify({ seq: 3, reset: false, base: 's1' }));
    mockStore.set('besync.discover.filters.u1', JSON.stringify({ minAge: 41 }));
    expect(await loadPendingSync('u1')).toEqual({ seq: 3, reset: false, base: 's1' });
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30 }));
    await mount();
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0]).toEqual([{ minAge: 41 }]);
  });

  it('ignores a malformed clear list in a marker', async () => {
    mockStore.set(PENDING_KEY, JSON.stringify({ seq: 1, reset: false, base: null, clear: ['smoking', 7, '', 'x'.repeat(80)] }));
    expect(await loadPendingSync('u1')).toEqual({ seq: 1, reset: false, base: null, clear: ['smoking'] });
    await markFilterSyncPending('u1', false, 's1', []);
    expect(await loadPendingSync('u1')).toEqual({ seq: 2, reset: false, base: 's1' });
  });

  it('keeps every cleared key when a newer change overtakes the first save (online race)', async () => {
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    act(() => {
      result.current.apply({ minAge: 35 }, ['smoking']);
      result.current.apply({ minAge: 36 });
    });
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0]).toEqual([{ minAge: 36 }, ['smoking']]);
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
    // confirmed: the next change does not send them again
    act(() => result.current.apply({ minAge: 37 }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(2));
    expect(mockAccountSave.mock.calls[1]).toEqual([{ minAge: 37 }]);
  });

  it('drops a key from the accumulated clears when it is set again before the save', async () => {
    mockAccountGet.mockResolvedValue(account(true, { smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    act(() => {
      result.current.apply({ minAge: 35 }, ['smoking']);
      result.current.apply({ minAge: 36, smoking: ['NEVER'], dealbreakers: ['smoking'] });
    });
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0]).toEqual([{ minAge: 36, smoking: ['NEVER'], dealbreakers: ['smoking'] }]);
  });
});

describe('a Reset is reconciled with what the account answers', () => {
  const pausedAnswer = account(false, { smoking: ['NEVER'] }, ['smoking'], 's9');

  it('keeps the paused values and the new stamp, so a later offline edit is replayed after a restart', async () => {
    mockAccountGet.mockResolvedValueOnce(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    const first = await mount();
    mockAccountReset.mockResolvedValue(pausedAnswer);
    act(() => first.result.current.reset());
    await waitFor(() => expect(first.result.current.overrides).toMatchObject({ smoking: ['NEVER'] }));
    expect(first.result.current.overrides.minAge).toBeUndefined();
    expect(await loadPendingSync('u1')).toBeNull();

    mockAccountSave.mockRejectedValueOnce(offline);
    act(() => first.result.current.apply({ smoking: ['NEVER'], dealbreakers: ['smoking'], minAge: 44 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ base: 's9' }));
    first.unmount();

    mockAccountSave.mockClear().mockResolvedValue({ updatedAt: 's10' });
    mockAccountGet.mockResolvedValue(pausedAnswer);
    await mount();
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0]).toEqual([{ minAge: 44, dealbreakers: [] }]);
  });

  it('a Basic edit made while the Reset runs keeps the paused values it answered, so renewal filters at once', async () => {
    mockAccountGet.mockResolvedValueOnce(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    let answer: (value: unknown) => void = () => undefined;
    mockAccountReset.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    act(() => result.current.reset());
    await waitFor(() => expect(mockAccountReset).toHaveBeenCalledTimes(1));
    mockAccountSave.mockResolvedValue(account(false, { minAge: 25, smoking: ['NEVER'] }, ['smoking'], 's10'));
    act(() => result.current.apply({ minAge: 25 }));
    await act(async () => answer(pausedAnswer));
    await waitFor(() =>
      expect(result.current.overrides).toEqual({ minAge: 25, smoking: ['NEVER'], dealbreakers: ['smoking'] }),
    );
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
    expect(mockAccountSave).toHaveBeenLastCalledWith({ minAge: 25, dealbreakers: [] });

    // Premium is renewed in the same session: the feed carries the paused filter again, no remount.
    mockAccountGet.mockResolvedValue(account(true, { minAge: 25, smoking: ['NEVER'] }, ['smoking'], 's2'));
    act(() => result.current.refreshAccess());
    await waitFor(() => expect(result.current.access.premium).toBe(true));
    expect(result.current.feedParams).toEqual({ minAge: 25, smoking: ['NEVER'], dealbreakers: ['smoking'] });
  });

  it('an edit made while the pending mark is rebased wins: shown and sent with the paused values', async () => {
    const { storage } = jest.requireMock('../../../utils/storage');
    mockAccountGet.mockResolvedValueOnce(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    let answer: (value: unknown) => void = () => undefined;
    mockAccountReset.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    act(() => result.current.reset());
    await waitFor(() => expect(mockAccountReset).toHaveBeenCalledTimes(1));
    act(() => result.current.apply({ minAge: 35 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ reset: false }));
    // Hold the next read of the pending mark: the rebase that follows the Reset answer.
    let resume: () => void = () => undefined;
    let held = false;
    const read = storage.getItem.getMockImplementation();
    storage.getItem.mockImplementation(async (key: string) => {
      if (key === PENDING_KEY && !held) {
        held = true;
        await new Promise<void>((done) => (resume = done));
      }
      return read(key);
    });
    mockAccountSave.mockResolvedValue(account(false, { minAge: 44, smoking: ['NEVER'] }, ['smoking'], 's10'));
    await act(async () => answer(pausedAnswer));
    await waitFor(() => expect(held).toBe(true));
    act(() => result.current.apply({ minAge: 44 }));
    await act(async () => resume());
    storage.getItem.mockImplementation(read);
    await waitFor(() => expect(result.current.overrides).toEqual({ minAge: 44, smoking: ['NEVER'], dealbreakers: ['smoking'] }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
    expect(result.current.overrides.minAge).toBe(44);
    expect(mockAccountSave).toHaveBeenLastCalledWith({ minAge: 44, dealbreakers: [] });
  });

  it('a newer edit keeps its own values and leaves out a paused key it removed', async () => {
    mockAccountGet.mockResolvedValueOnce(account(false, { smoking: ['NEVER'], drinking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    let answer: (value: unknown) => void = () => undefined;
    mockAccountReset.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    act(() => result.current.reset());
    await waitFor(() => expect(mockAccountReset).toHaveBeenCalledTimes(1));
    act(() => result.current.apply({ minAge: 25 }, ['drinking']));
    await act(async () => answer(account(false, { smoking: ['NEVER'], drinking: ['NEVER'] }, ['smoking'], 's9')));
    await waitFor(() => expect(result.current.overrides).toMatchObject({ smoking: ['NEVER'] }));
    expect(result.current.overrides).toEqual({ minAge: 25, smoking: ['NEVER'], dealbreakers: ['smoking'] });
  });

  it('a Reset a Basic edit overtook before it was sent: the save answer brings the paused values back', async () => {
    mockAccountGet.mockResolvedValueOnce(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    mockAccountSave.mockResolvedValue(account(false, { minAge: 25, smoking: ['NEVER'] }, ['smoking'], 's10'));
    act(() => {
      result.current.reset();
      result.current.apply({ minAge: 25 });
    });
    await waitFor(() => expect(result.current.overrides).toMatchObject({ smoking: ['NEVER'] }));
    expect(mockAccountReset).not.toHaveBeenCalled();
    expect(mockAccountSave).toHaveBeenCalledTimes(1);
    expect(result.current.overrides).toEqual({ minAge: 25, smoking: ['NEVER'], dealbreakers: ['smoking'] });
  });

  it('a stale save answer never brings back a value a Premium user removed meanwhile', async () => {
    mockAccountGet.mockResolvedValueOnce(account(true, {}, [], 's1'));
    const { result } = await mount();
    let answer: (value: unknown) => void = () => undefined;
    mockAccountSave.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    act(() => result.current.apply({ education: ['MASTERS'] }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    mockAccountSave.mockResolvedValue(account(true, {}, [], 's3'));
    act(() => result.current.apply({}));
    await act(async () => answer(account(true, { education: ['MASTERS'] }, [], 's2')));
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
    expect(result.current.overrides).toEqual({});
    expect(mockAccountSave).toHaveBeenLastCalledWith({});
  });

  it('a stale save answer never brings back a Basic value a free user removed meanwhile', async () => {
    mockAccountGet.mockResolvedValueOnce(account(false, {}, [], 's1'));
    const { result } = await mount();
    let answer: (value: unknown) => void = () => undefined;
    mockAccountSave.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    act(() => result.current.apply({ intentions: ['LONG_TERM'] }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    mockAccountSave.mockResolvedValue(account(false, { minAge: 30 }, [], 's3'));
    act(() => result.current.apply({ minAge: 30 }));
    await act(async () => answer(account(false, { intentions: ['LONG_TERM'] }, [], 's2')));
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
    expect(result.current.overrides).toEqual({ minAge: 30 });
    expect(mockAccountSave).toHaveBeenLastCalledWith({ minAge: 30 });
  });

  it('a Premium value removed while Premium lapses during an older save stays removed', async () => {
    mockAccountGet.mockResolvedValueOnce(account(true, {}, [], 's1'));
    const { result } = await mount();
    let answer: (value: unknown) => void = () => undefined;
    mockAccountSave.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    act(() => result.current.apply({ education: ['MASTERS'] }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    mockAccountSave.mockResolvedValue(account(false, {}, [], 's3'));
    act(() => result.current.apply({}));
    await act(async () => answer(account(false, { education: ['MASTERS'] }, [], 's2')));
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
    expect(result.current.overrides).toEqual({});
  });

  it('paused dealbreakers keep their slots and the newer ones fill the rest, as the server stores them', async () => {
    mockAccountGet.mockResolvedValueOnce(account(false, { smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    let answer: (value: unknown) => void = () => undefined;
    mockAccountReset.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    act(() => result.current.reset());
    await waitFor(() => expect(mockAccountReset).toHaveBeenCalledTimes(1));
    const own = { intentions: ['LONG_TERM'], familyPlans: ['WANTS'], kids: ['NONE'] };
    act(() => result.current.apply({ ...own, dealbreakers: ['intentions', 'familyPlans', 'kids'] }));
    await act(async () => answer(account(false, { smoking: ['NEVER'] }, ['smoking'], 's9')));
    await waitFor(() => expect(result.current.overrides).toMatchObject({ smoking: ['NEVER'] }));
    expect(result.current.overrides.dealbreakers).toEqual(['intentions', 'familyPlans', 'smoking']);
  });

  it('on a fully deleted account (null stamp) shows nothing and builds on null', async () => {
    mockAccountGet.mockResolvedValueOnce(account(true, { minAge: 30 }));
    const { result } = await mount();
    mockAccountReset.mockResolvedValue(account(true, {}, [], null));
    mockAccountSave.mockRejectedValueOnce(offline);
    act(() => result.current.reset());
    await waitFor(() => expect(mockAccountReset).toHaveBeenCalledTimes(1));
    expect(result.current.overrides).toEqual({});
    act(() => result.current.apply({ minAge: 22 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ base: null }));
  });

  it('startup: replays a pending Reset and shows the paused values the account kept', async () => {
    await markFilterSyncPending('u1', true, 's1');
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    mockAccountReset.mockResolvedValue(pausedAnswer);
    const { result } = await mount();
    expect(mockAccountReset).toHaveBeenCalledTimes(1);
    expect(result.current.overrides).toMatchObject({ smoking: ['NEVER'] });
    expect(result.current.overrides.minAge).toBeUndefined();
    expect(await loadPendingSync('u1')).toBeNull();
    // the stamp it builds on is the one the Reset produced
    mockAccountSave.mockRejectedValueOnce(offline);
    act(() => result.current.apply({ smoking: ['NEVER'], minAge: 50 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ base: 's9' }));
  });

  it('startup: a pending Reset the account answers empty shows nothing and builds on null', async () => {
    await markFilterSyncPending('u1', true, 's1');
    mockAccountGet.mockResolvedValue(account(true, { minAge: 30 }));
    const { result } = await mount();
    expect(result.current.overrides).toEqual({});
    mockAccountSave.mockRejectedValueOnce(offline);
    act(() => result.current.apply({ minAge: 50 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ base: null }));
  });
});

describe('an older save never wipes a newer change from the device', () => {
  it('a newer edit written while the older cleanup runs keeps its copy and mark, and is replayed after a remount', async () => {
    const { storage } = jest.requireMock('../../../utils/storage');
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30 }));
    const first = await mount();
    // Hold the first delete of the device copy: the cleanup after the age-35 save is confirmed.
    let resume: () => void = () => undefined;
    let held = false;
    const remove = storage.deleteItem.getMockImplementation();
    storage.deleteItem.mockImplementation(async (key: string) => {
      if (key === 'besync.discover.filters.u1' && !held) {
        held = true;
        await new Promise<void>((done) => (resume = done));
      }
      return remove(key);
    });
    mockAccountSave.mockResolvedValueOnce(account(false, { minAge: 35 }, [], 's2')).mockRejectedValue(offline);
    act(() => first.result.current.apply({ minAge: 35 }));
    await waitFor(() => expect(held).toBe(true));
    act(() => first.result.current.apply({ minAge: 44 }));
    await act(async () => resume());
    storage.deleteItem.mockImplementation(remove);
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(2));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ reset: false, base: 's2' }));
    first.unmount();

    mockAccountSave.mockReset().mockResolvedValue(account(false, { minAge: 44 }, [], 's3'));
    mockAccountGet.mockResolvedValue(account(false, { minAge: 35 }, [], 's2'));
    const second = await mount();
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0][0]).toMatchObject({ minAge: 44 });
    await waitFor(() => expect(second.result.current.overrides.minAge).toBe(44));
  });
});

describe('a refused older save never overrides a newer change', () => {
  it('a 403 on an older save keeps the newer edit on screen and on the device, and replays it after a remount', async () => {
    const forbidden = { response: { status: 403, data: { code: 'PREMIUM_FILTER_REQUIRED', keys: ['smoking'] } } };
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30 }));
    const first = await mount();
    let refuse: (error: unknown) => void = () => undefined;
    mockAccountSave.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject))).mockRejectedValue(offline);
    act(() => first.result.current.apply({ minAge: 35, smoking: ['NEVER'] }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    act(() => first.result.current.apply({ minAge: 44 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ seq: 2 }));
    await act(async () => refuse(forbidden));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(2));
    expect(first.result.current.overrides).toEqual({ minAge: 44 });
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ seq: 2, reset: false }));
    first.unmount();

    mockAccountSave.mockReset().mockResolvedValue(account(false, { minAge: 44 }, [], 's3'));
    await mount();
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0][0]).toMatchObject({ minAge: 44 });
  });
});
