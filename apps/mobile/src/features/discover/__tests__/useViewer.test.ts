import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useViewer } from '../useViewerContext';

const mockGetMyProfile = jest.fn();
const focusListeners: Array<() => void> = [];
const mockUnsubscribe = jest.fn();

jest.mock('../../../api/profile', () => ({
  profileApi: { getMyProfile: (...args: unknown[]) => mockGetMyProfile(...args) },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('@react-navigation/native', () => {
  const navigation = {
    addListener: (event: string, cb: () => void) => {
      if (event === 'focus') focusListeners.push(cb);
      return mockUnsubscribe;
    },
  };
  return { useNavigation: () => navigation };
});

const withScore = (score: number) => ({
  datingMode: 'SERIOUS',
  prompts: [],
  completeness: { score, items: [] },
});

describe('useViewer', () => {
  beforeEach(() => {
    focusListeners.length = 0;
    mockGetMyProfile.mockReset();
    mockUnsubscribe.mockReset();
  });

  it('should_refetch_the_own_profile_when_the_screen_regains_focus', async () => {
    mockGetMyProfile.mockResolvedValueOnce(withScore(40)).mockResolvedValueOnce(withScore(50));
    const { result } = renderHook(() => useViewer());
    act(() => focusListeners.forEach((listener) => listener())); // the focus right after mount
    await waitFor(() => expect(result.current.completeness?.score).toBe(40));

    await act(async () => {
      focusListeners.forEach((listener) => listener());
    });

    await waitFor(() => expect(result.current.completeness?.score).toBe(50));
    expect(mockGetMyProfile).toHaveBeenCalledTimes(2);
  });

  it('should_fetch_the_own_profile_once_on_mount_even_when_the_first_focus_event_fires', async () => {
    mockGetMyProfile.mockResolvedValue(withScore(40));
    const { result } = renderHook(() => useViewer());
    // React Navigation emits focus right after mount, while the mount load is still running.
    await act(async () => {
      focusListeners.forEach((listener) => listener());
    });
    await waitFor(() => expect(result.current.completeness?.score).toBe(40));
    expect(mockGetMyProfile).toHaveBeenCalledTimes(1);
  });

  it('should_refresh_on_a_focus_that_arrives_during_a_slow_mount_load_after_the_first_one', async () => {
    let finish: (v: unknown) => void = () => undefined;
    mockGetMyProfile
      .mockReturnValueOnce(new Promise((r) => (finish = r)))
      .mockResolvedValueOnce(withScore(60));
    const { result } = renderHook(() => useViewer());
    await act(async () => {
      focusListeners.forEach((listener) => listener()); // first focus after mount: skipped
      focusListeners.forEach((listener) => listener()); // returning from an edit screen: refreshes
    });
    await waitFor(() => expect(result.current.completeness?.score).toBe(60));
    expect(mockGetMyProfile).toHaveBeenCalledTimes(2);
    finish(withScore(40));
  });

  it('should_unsubscribe_from_focus_on_unmount', async () => {
    mockGetMyProfile.mockResolvedValue(withScore(40));
    const { unmount } = renderHook(() => useViewer());
    await waitFor(() => expect(mockGetMyProfile).toHaveBeenCalled());
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it('should_expose_only_the_compared_detail_fields_from_the_same_fetch', async () => {
    mockGetMyProfile.mockResolvedValue({
      ...withScore(40),
      kidsWants: 'WANTS',
      smoking: null,
      interests: ['hiking'],
      lookingFor: ['kindness'],
      languages: ['nl'],
      religion: 'OTHER',
      starSign: 'LEO',
    });
    const { result } = renderHook(() => useViewer());
    await waitFor(() => expect(result.current.context).not.toBeNull());
    expect(result.current.context?.details).toEqual({
      kidsWants: 'WANTS',
      interests: ['hiking'],
      lookingFor: ['kindness'],
      languages: ['nl'],
    });
    expect(mockGetMyProfile).toHaveBeenCalledTimes(1);
  });
});
