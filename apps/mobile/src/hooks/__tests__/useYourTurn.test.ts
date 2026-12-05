import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockGetYourTurn = jest.fn();
const mockFocus = jest.fn();

jest.mock('../../api/chat', () => ({
  chatApi: { getYourTurn: (...args: unknown[]) => mockGetYourTurn(...args) },
}));
jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    // Runs on mount like a focused screen; the callback is kept so a test can "refocus".
    useFocusEffect: (cb: () => void) => {
      mockFocus(cb);
      React.useEffect(cb, [cb]);
    },
  };
});

import { useYourTurn } from '../useYourTurn';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('useYourTurn', () => {
  it('loads count and cap and says whether the cap is reached', async () => {
    mockGetYourTurn.mockResolvedValue({ yourTurnCount: 2, yourTurnCap: 6 });
    const { result } = renderHook(() => useYourTurn());
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ count: 2, cap: 6, atCap: false });
  });

  it('reports atCap when count reaches the cap', async () => {
    mockGetYourTurn.mockResolvedValue({ yourTurnCount: 6, yourTurnCap: 6 });
    const { result } = renderHook(() => useYourTurn());
    await waitFor(() => expect(result.current.atCap).toBe(true));
  });

  it('refreshes every time the screen gains focus', async () => {
    mockGetYourTurn.mockResolvedValue({ yourTurnCount: 1, yourTurnCap: 6 });
    const { result } = renderHook(() => useYourTurn());
    await waitFor(() => expect(result.current.count).toBe(1));
    expect(mockGetYourTurn).toHaveBeenCalledTimes(1);

    mockGetYourTurn.mockResolvedValue({ yourTurnCount: 4, yourTurnCap: 6 });
    const onFocus = mockFocus.mock.calls[mockFocus.mock.calls.length - 1][0] as () => void;
    await act(async () => onFocus());

    await waitFor(() => expect(result.current.count).toBe(4));
    expect(mockGetYourTurn).toHaveBeenCalledTimes(2);
  });

  it('keeps the last known value when a refresh fails', async () => {
    mockGetYourTurn.mockResolvedValueOnce({ yourTurnCount: 3, yourTurnCap: 6 });
    const { result } = renderHook(() => useYourTurn());
    await waitFor(() => expect(result.current.count).toBe(3));

    mockGetYourTurn.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current).toMatchObject({ count: 3, cap: 6, loading: false });
  });

  it('shows the default cap and not-loading when the first load fails', async () => {
    mockGetYourTurn.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useYourTurn());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ count: 0, cap: 6, atCap: false });
  });
});
