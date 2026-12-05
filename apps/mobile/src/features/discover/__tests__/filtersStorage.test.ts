import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockStore = new Map<string, string>();
const mockGet = jest.fn(async (key: string) => mockStore.get(key) ?? null);
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: (key: string) => mockGet(key),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));

// The account is unreachable unless a test says otherwise (the account flow is also in DiscoverDeck.filters.test)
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

import {
  clearFilterOverrides,
  filtersKeyFor,
  loadFilterOverrides,
  sanitizeOverrides,
  saveFilterOverrides,
} from '../filters/storage';
import { loadPendingSync, markFilterSyncPending } from '../filters/pendingSync';
import { useClearFiltersOnSignOut } from '../filters/useClearFiltersOnSignOut';
import { useDiscoverFilters } from '../filters/useDiscoverFilters';

beforeEach(() => {
  mockStore.clear();
  mockGet.mockClear();
  mockAccountGet.mockReset().mockRejectedValue(new Error('offline'));
  mockAccountSave.mockReset().mockRejectedValue(new Error('offline'));
  mockAccountReset.mockReset().mockResolvedValue(undefined);
});

describe('filter override storage', () => {
  it('saves and loads per user id', async () => {
    await saveFilterOverrides('u1', { minAge: 25, languages: ['nl'] });
    await saveFilterOverrides('u2', { maxDistanceKm: 5 });
    expect(await loadFilterOverrides('u1')).toEqual({ minAge: 25, languages: ['nl'], dealbreakers: ['languages'] });
    expect(await loadFilterOverrides('u2')).toEqual({ maxDistanceKm: 5 });
  });

  it('saving nothing removes the entry', async () => {
    await saveFilterOverrides('u1', { minAge: 25 });
    await saveFilterOverrides('u1', {});
    expect(mockStore.has(filtersKeyFor('u1'))).toBe(false);
  });

  it('clears one user', async () => {
    await saveFilterOverrides('u1', { minAge: 25 });
    await clearFilterOverrides('u1');
    expect(await loadFilterOverrides('u1')).toEqual({});
  });

  it('reads garbage and storage failures as "no overrides"', async () => {
    mockStore.set(filtersKeyFor('u1'), '{not json');
    expect(await loadFilterOverrides('u1')).toEqual({});
    mockGet.mockRejectedValueOnce(new Error('keychain locked'));
    expect(await loadFilterOverrides('u1')).toEqual({});
  });

  it('cuts stored lists to the server limits so an old entry cannot cause a 400', () => {
    const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect(sanitizeOverrides({ languages: many, familyPlans: many, smoking: many, intentions: many })).toEqual({
      languages: many.slice(0, 5),
      familyPlans: many.slice(0, 4),
      smoking: many.slice(0, 4),
      intentions: many.slice(0, 6),
      dealbreakers: ['intentions', 'familyPlans', 'languages'],
    });
  });

  it('drops malformed values and keeps the good ones', () => {
    expect(
      sanitizeOverrides({
        minAge: 17,
        maxAge: 60,
        maxDistanceKm: 0,
        intentions: ['CASUAL', 5, '', 'CASUAL'],
        languages: 'nl',
        extra: 'x',
      }),
    ).toEqual({ maxAge: 60, intentions: ['CASUAL'], dealbreakers: ['intentions'] });
    expect(sanitizeOverrides({ minAge: 50, maxAge: 30 })).toEqual({});
    expect(sanitizeOverrides(null)).toEqual({});
    expect(sanitizeOverrides([1])).toEqual({});
  });

  it('drops a list with no usable value, and a crossed height range', () => {
    expect(sanitizeOverrides({ smoking: [7, '', 'x'.repeat(41)], minHeightCm: 190, maxHeightCm: 160 })).toEqual({});
    expect(sanitizeOverrides({ minHeightCm: 160, maxHeightCm: 190 })).toEqual({
      minHeightCm: 160,
      maxHeightCm: 190,
      dealbreakers: ['height'],
    });
  });

  it('keeps verifiedOnly and runOut only when true, in the stored key order', () => {
    const clean = sanitizeOverrides({
      runOut: true,
      verifiedOnly: true,
      maxHeightCm: 190,
      languages: ['nl'],
      maxDistanceKm: 30,
      maxAge: 40,
      minAge: 20,
      flexible: ['languages'],
    });
    expect(Object.keys(clean)).toEqual([
      'minAge',
      'maxAge',
      'maxDistanceKm',
      'languages',
      'maxHeightCm',
      'verifiedOnly',
      'runOut',
      'dealbreakers',
    ]);
    expect(clean.dealbreakers).toEqual(['height', 'verified']);
    expect(sanitizeOverrides({ verifiedOnly: false, runOut: 'yes' })).toEqual({});
  });
});

describe('useDiscoverFilters', () => {
  it('is ready after reading the saved overrides', async () => {
    await saveFilterOverrides('u1', { minAge: 30 });
    const { result } = renderHook(() => useDiscoverFilters('u1'));
    expect(result.current.ready).toBe(false);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.overrides).toEqual({ minAge: 30 });
  });

  it('applies and persists, and Reset clears screen and device', async () => {
    const { result } = renderHook(() => useDiscoverFilters('u1'));
    await waitFor(() => expect(result.current.ready).toBe(true));

    act(() => result.current.apply({ smoking: ['NEVER'] }));
    expect(result.current.overrides).toEqual({ smoking: ['NEVER'] });
    await waitFor(() => expect(mockStore.has(filtersKeyFor('u1'))).toBe(true));

    act(() => result.current.reset());
    expect(result.current.overrides).toEqual({});
    await waitFor(() => expect(mockStore.has(filtersKeyFor('u1'))).toBe(false));
  });

  it('has no overrides and is ready without a user', async () => {
    const { result } = renderHook(() => useDiscoverFilters(undefined));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.overrides).toEqual({});
  });
});

describe('useClearFiltersOnSignOut', () => {
  it('clears the old user on logout, and on a switch to another user', async () => {
    await saveFilterOverrides('u1', { minAge: 30 });
    await saveFilterOverrides('u2', { minAge: 40 });
    const { rerender } = renderHook(({ id }: { id?: string }) => useClearFiltersOnSignOut(id), {
      initialProps: { id: 'u1' } as { id?: string },
    });
    expect(mockStore.has(filtersKeyFor('u1'))).toBe(true);

    rerender({ id: undefined });
    await waitFor(() => expect(mockStore.has(filtersKeyFor('u1'))).toBe(false));
    expect(mockStore.has(filtersKeyFor('u2'))).toBe(true);

    rerender({ id: 'u2' });
    rerender({ id: 'u3' });
    await waitFor(() => expect(mockStore.has(filtersKeyFor('u2'))).toBe(false));
  });

  it('keeps the overrides while the same user stays signed in', async () => {
    await saveFilterOverrides('u1', { minAge: 30 });
    const { rerender } = renderHook(({ id }: { id?: string }) => useClearFiltersOnSignOut(id), {
      initialProps: { id: 'u1' } as { id?: string },
    });
    rerender({ id: 'u1' });
    expect(await loadFilterOverrides('u1')).toEqual({ minAge: 30 });
  });
});

describe('no lost saves (T-217)', () => {
  const account = (updatedAt: string | null, filters: Record<string, unknown> = {}) => ({
    filters,
    dealbreakers: [],
    runOut: false,
    updatedAt,
  });
  const mount = async (id = 'u1') => {
    const view = renderHook(() => useDiscoverFilters(id));
    await waitFor(() => expect(view.result.current.ready).toBe(true));
    return view;
  };

  it('keeps a failed save pending, and the next load pushes it while the account is unchanged', async () => {
    mockAccountGet.mockResolvedValue(account('s1', { minAge: 25 }));
    const first = await mount();
    act(() => first.result.current.apply({ minAge: 33 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ seq: 1, base: 's1' }));
    expect(mockStore.get(filtersKeyFor('u1'))).toContain('33');
    first.unmount();

    // the account still carries the stamp the change was made on: push it
    mockAccountSave.mockResolvedValue({ updatedAt: 's2' });
    const second = await mount();
    expect(mockAccountSave).toHaveBeenCalledWith({ minAge: 33 });
    expect(second.result.current.overrides).toEqual({ minAge: 33 });
    expect(await loadPendingSync('u1')).toBeNull();
    expect(mockStore.has(filtersKeyFor('u1'))).toBe(false);
  });

  it('pushes a change made while the account could not be read at all (stamp unknown)', async () => {
    const first = await mount();
    act(() => first.result.current.apply({ minAge: 33 }));
    await waitFor(async () => expect(await loadPendingSync('u1')).not.toBeNull());
    first.unmount();
    mockAccountGet.mockResolvedValue(account('s1', { minAge: 25 }));
    mockAccountSave.mockResolvedValue({ updatedAt: 's2' });
    const second = await mount();
    expect(mockAccountSave).toHaveBeenCalledWith({ minAge: 33 });
    expect(second.result.current.overrides).toEqual({ minAge: 33 });
  });

  it('lets the account win when its stamp moved (changed from another phone), whatever the device clock says', async () => {
    await saveFilterOverrides('u1', { minAge: 33 });
    await markFilterSyncPending('u1', false, 's1');
    mockAccountGet.mockResolvedValue(account('s7', { minAge: 40 }));
    const { result } = await mount();
    expect(mockAccountSave).not.toHaveBeenCalled();
    expect(result.current.overrides).toMatchObject({ minAge: 40 });
    expect(await loadPendingSync('u1')).toBeNull();
    expect(mockStore.has(filtersKeyFor('u1'))).toBe(false);
  });

  it('replays a Reset that never reached the account, while the stamp matches', async () => {
    mockAccountGet.mockResolvedValue(account('s1', { minAge: 25 }));
    mockAccountReset.mockRejectedValue(new Error('offline'));
    const first = await mount();
    act(() => first.result.current.reset());
    await waitFor(async () => expect(await loadPendingSync('u1')).toMatchObject({ reset: true, base: 's1' }));
    first.unmount();
    mockAccountReset.mockClear();

    mockAccountReset.mockRejectedValueOnce(new Error('offline'));
    const second = await mount();
    // the replay failed too: nothing is shown from the old account copy, and it stays pending
    expect(second.result.current.overrides).toEqual({});
    expect((await loadPendingSync('u1'))?.reset).toBe(true);
    second.unmount();

    mockAccountReset.mockResolvedValue(undefined);
    const third = await mount();
    expect(mockAccountReset).toHaveBeenCalledTimes(2);
    expect(third.result.current.overrides).toEqual({});
    expect(await loadPendingSync('u1')).toBeNull();
  });

  it('numbers the device copies, and a change waiting behind a confirmed save builds on its stamp', async () => {
    mockAccountGet.mockResolvedValue(account('s1'));
    let confirmFirst: (v: unknown) => void = () => undefined;
    mockAccountSave.mockImplementationOnce(() => new Promise((r) => (confirmFirst = r)));
    const { result } = await mount();
    act(() => result.current.apply({ minAge: 30 }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1)); // in flight
    act(() => result.current.apply({ minAge: 31 }));
    await waitFor(async () => expect((await loadPendingSync('u1'))?.seq).toBe(2));
    await act(async () => {
      confirmFirst({ updatedAt: 's2' });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(await loadPendingSync('u1')).toMatchObject({ seq: 2, base: 's2' });
  });

  it('sends saves in order and drops one that a newer change overtook', async () => {
    mockAccountGet.mockResolvedValue(account(null));
    mockAccountSave.mockResolvedValue({});
    const { result } = await mount();
    act(() => {
      result.current.apply({ minAge: 30 });
      result.current.apply({ minAge: 31 });
      result.current.apply({ minAge: 32 });
    });
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalled());
    await waitFor(async () => expect(await loadPendingSync('u1')).toBeNull());
    expect(mockAccountSave.mock.calls.map((c) => c[0])).toEqual([{ minAge: 32 }]);
  });

  it('a Reset after a save wins: the older save is not sent after it', async () => {
    mockAccountGet.mockResolvedValue(account(null));
    mockAccountSave.mockResolvedValue({});
    const { result } = await mount();
    act(() => {
      result.current.apply({ minAge: 30 });
      result.current.reset();
    });
    await waitFor(() => expect(mockAccountReset).toHaveBeenCalledTimes(1));
    expect(mockAccountSave).not.toHaveBeenCalled();
  });
});
