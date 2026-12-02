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

import { loadPendingSync } from '../filters/pendingSync';
import { useDiscoverFilters } from '../filters/useDiscoverFilters';

const KEYS = ['height', 'lookingFor', 'education', 'exercise', 'drinking', 'smoking', 'cannabis', 'starSign', 'interests'];
const account = (premium: boolean, filters: Record<string, unknown>, dealbreakers: string[] = [], updatedAt = 's1') => ({
  filters,
  dealbreakers,
  runOut: false,
  updatedAt,
  premiumKeys: KEYS,
  premium,
  paused: [],
});
const forbidden = { response: { status: 403, data: { code: 'PREMIUM_FILTER_REQUIRED', keys: ['smoking'] } } };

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

describe('useDiscoverFilters and Premium (T-228)', () => {
  it('keeps the saved Premium values for a free user but never puts them in what is sent', async () => {
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30, smoking: ['NEVER'], minHeightCm: 170 }, ['smoking']));
    const { result } = await mount();
    expect(result.current.access).toEqual({ premiumKeys: KEYS, premium: false });
    expect(result.current.overrides).toMatchObject({ minAge: 30, smoking: ['NEVER'], minHeightCm: 170 });
    expect(result.current.feedParams.smoking).toBeUndefined();
    expect(result.current.feedParams.minHeightCm).toBeUndefined();
    expect(result.current.feedParams).toMatchObject({ minAge: 30, dealbreakers: [] });
  });

  it('sends a free user no Premium value on save, and names what was cleared', async () => {
    mockAccountGet.mockResolvedValue(account(false, { minAge: 30, smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    act(() => result.current.apply({ minAge: 35 }, ['smoking']));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    const [body, clear] = mockAccountSave.mock.calls[0] as [Record<string, unknown>, string[]];
    expect(body).toEqual({ minAge: 35 });
    expect(clear).toEqual(['smoking']);
  });

  it('sends a free user a plain save (one argument) when nothing was cleared, even with paused values saved', async () => {
    mockAccountGet.mockResolvedValue(account(false, { smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    act(() => result.current.apply({ smoking: ['NEVER'], dealbreakers: ['smoking'], minAge: 40 }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0]).toEqual([{ minAge: 40, dealbreakers: [] }]);
  });

  it('lets a Premium user send everything', async () => {
    mockAccountGet.mockResolvedValue(account(true, { smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    expect(result.current.feedParams).toMatchObject({ smoking: ['NEVER'], dealbreakers: ['smoking'] });
    act(() => result.current.apply({ smoking: ['NEVER'], dealbreakers: ['smoking'], interests: ['hiking'] }));
    await waitFor(() => expect(mockAccountSave).toHaveBeenCalledTimes(1));
    expect(mockAccountSave.mock.calls[0]).toEqual([{ smoking: ['NEVER'], dealbreakers: ['smoking'], interests: ['hiking'] }]);
  });

  it('treats an older server without the list as nothing Premium', async () => {
    mockAccountGet.mockResolvedValue({ filters: { smoking: ['NEVER'] }, dealbreakers: [], runOut: false, updatedAt: 's1' });
    const { result } = await mount();
    expect(result.current.access).toEqual({ premiumKeys: [], premium: false });
    expect(result.current.feedParams).toMatchObject({ smoking: ['NEVER'] });
  });

  it('on 403 PREMIUM_FILTER_REQUIRED drops the pending mark, re-reads the account and never retries', async () => {
    mockAccountGet.mockResolvedValueOnce(account(true, { smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    // Premium ended on the server: the save is refused, the account now says so
    mockAccountSave.mockRejectedValue(forbidden);
    mockAccountGet.mockResolvedValue(account(false, { smoking: ['NEVER'] }, ['smoking'], 's3'));
    act(() => result.current.apply({ smoking: ['NEVER'], interests: ['hiking'], dealbreakers: ['smoking'] }));
    await waitFor(() => expect(result.current.access.premium).toBe(false));
    await waitFor(() => expect(mockAccountGet).toHaveBeenCalledTimes(2));
    expect(mockAccountSave).toHaveBeenCalledTimes(1);
    expect(await loadPendingSync('u1')).toBeNull();
    expect(result.current.overrides).toMatchObject({ smoking: ['NEVER'] });
    expect(result.current.overrides.interests).toBeUndefined();
    // the account's copy is what stands, and nothing else is sent afterwards
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(mockAccountSave).toHaveBeenCalledTimes(1);
  });

  it('adopts a new Premium answer when asked again (the sheet opening)', async () => {
    mockAccountGet.mockResolvedValueOnce(account(false, { smoking: ['NEVER'] }, ['smoking']));
    const { result } = await mount();
    expect(result.current.feedParams.smoking).toBeUndefined();
    mockAccountGet.mockResolvedValue(account(true, { smoking: ['NEVER'] }, ['smoking']));
    act(() => result.current.refreshAccess());
    await waitFor(() => expect(result.current.access.premium).toBe(true));
    expect(result.current.feedParams.smoking).toEqual(['NEVER']);
  });

  it('keeps what it has when asking again fails', async () => {
    mockAccountGet.mockResolvedValueOnce(account(true, {}));
    const { result } = await mount();
    mockAccountGet.mockRejectedValue(new Error('offline'));
    act(() => result.current.refreshAccess());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(result.current.access.premium).toBe(true);
  });
});
