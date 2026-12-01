import { renderHook, waitFor } from '@testing-library/react-native';
import { dismissalsKey, LEGACY_DISMISSALS_KEY } from '../dismissalStore';
import { resetLegacyClearedForTests, useClearDismissalsOnSignOut } from '../useClearDismissalsOnSignOut';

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

const render = (id?: string) =>
  renderHook(({ id: userId }: { id?: string }) => useClearDismissalsOnSignOut(userId), {
    initialProps: { id } as { id?: string },
  });

beforeEach(() => {
  mockStore.clear();
  resetLegacyClearedForTests();
  mockStore.set(dismissalsKey('u1'), '{"bio":1}');
  mockStore.set(dismissalsKey('u2'), '{"bio":2}');
});

describe('useClearDismissalsOnSignOut', () => {
  it('clears the old user on logout and on a switch, never on the first sign-in', async () => {
    const { rerender } = render('u1');
    expect(mockStore.has(dismissalsKey('u1'))).toBe(true);

    rerender({ id: undefined });
    await waitFor(() => expect(mockStore.has(dismissalsKey('u1'))).toBe(false));
    expect(mockStore.has(dismissalsKey('u2'))).toBe(true);

    rerender({ id: 'u2' });
    expect(mockStore.has(dismissalsKey('u2'))).toBe(true);
    rerender({ id: 'u3' });
    await waitFor(() => expect(mockStore.has(dismissalsKey('u2'))).toBe(false));
  });

  it('does not clear when signing in from signed out', async () => {
    const { rerender } = render(undefined);
    rerender({ id: 'u1' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockStore.has(dismissalsKey('u1'))).toBe(true);
  });

  it('deletes the legacy device-wide key once per app run', async () => {
    mockStore.set(LEGACY_DISMISSALS_KEY, '{"bio":1}');
    render('u1');
    await waitFor(() => expect(mockStore.has(LEGACY_DISMISSALS_KEY)).toBe(false));
    mockStore.set(LEGACY_DISMISSALS_KEY, '{"bio":1}');
    render('u1');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockStore.has(LEGACY_DISMISSALS_KEY)).toBe(true);
  });
});
