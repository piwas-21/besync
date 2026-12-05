import { act, renderHook } from '@testing-library/react-native';

const mockToast = { show: jest.fn() };
const mockSuccess = jest.fn();
jest.mock('../../../../design', () => ({
  useToast: () => mockToast,
  haptics: { success: () => mockSuccess() },
}));

import { useSaveFeedback } from '../useSaveFeedback';

beforeEach(() => jest.clearAllMocks());

describe('useSaveFeedback', () => {
  it('a saved field plays the success haptic and shows the Saved toast', () => {
    const { result } = renderHook(() => useSaveFeedback());
    act(() => result.current.saved());
    expect(mockSuccess).toHaveBeenCalledTimes(1);
    expect(mockToast.show).toHaveBeenCalledWith({ message: 'Saved.', tone: 'success' });
  });

  it('a failed run shows an error toast with Try again and no success haptic; retrying can succeed', async () => {
    const attempt = jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { result } = renderHook(() => useSaveFeedback());
    await act(async () => {
      await result.current.run(attempt);
    });
    expect(mockSuccess).not.toHaveBeenCalled();
    const error = mockToast.show.mock.calls[0]![0];
    expect(error.tone).toBe('error');
    await act(async () => error.action.onPress());
    expect(attempt).toHaveBeenCalledTimes(2);
    expect(mockSuccess).toHaveBeenCalledTimes(1);
  });
});
