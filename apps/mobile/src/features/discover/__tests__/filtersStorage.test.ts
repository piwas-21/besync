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

// The account is unreachable here: the device copy stands in (the account flow is in DiscoverDeck.filters.test)
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getFilterSettings: jest.fn().mockRejectedValue(new Error('offline')),
    saveFilterSettings: jest.fn().mockRejectedValue(new Error('offline')),
    resetFilterSettings: jest.fn().mockResolvedValue(undefined),
  },
}));

import {
  clearFilterOverrides,
  filtersKeyFor,
  loadFilterOverrides,
  sanitizeOverrides,
  saveFilterOverrides,
} from '../filters/storage';
import { useClearFiltersOnSignOut, useDiscoverFilters } from '../filters/useDiscoverFilters';

beforeEach(() => {
  mockStore.clear();
  mockGet.mockClear();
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
