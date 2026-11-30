import { renderHook } from '@testing-library/react-native';
import { usePreviewProfile } from '../usePreviewProfile';

jest.mock('../../../../api', () => ({ profileApi: { getProfile: jest.fn() } }));

describe('usePreviewProfile', () => {
  it('without a user id the status is error, not an endless skeleton', () => {
    const { result } = renderHook(() => usePreviewProfile(undefined, 0, true));
    expect(result.current.status).toBe('error');
  });
});
