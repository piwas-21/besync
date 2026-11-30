import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { setLocaleForTests } from '../../../i18n';

const mockGoBack = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack, navigate: jest.fn() }),
  useRoute: () => ({ params: { userId: 'u1' } }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  // Sheet reads the context directly (no provider means no inset).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SafeAreaInsetsContext: require('react').createContext(null),
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
  },
}));
jest.mock('../../../api/safety', () => ({
  safetyApi: { blockUser: jest.fn() },
  getSafetyErrorMessage: (_e: unknown, fallback: string) => fallback,
  REPORT_DESCRIPTION_MAX: 1000,
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));

import { PublicProfileScreen } from '../PublicProfileScreen';

describe('T-110 PublicProfileScreen fallbacks in Dutch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('nl');
    mockGetMyProfile.mockResolvedValue({ datingMode: 'LONG_TERM', prompts: [] });
  });
  afterEach(() => setLocaleForTests(null));

  it('shows the Dutch unavailable state and go-back button', async () => {
    mockGetProfile.mockRejectedValue({ response: { status: 404 } });
    render(<PublicProfileScreen />);
    expect(await screen.findByText('Dit profiel is niet meer beschikbaar')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Terug' }));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('shows the Dutch load failure and retry', async () => {
    mockGetProfile.mockRejectedValue({ response: { status: 500 } });
    render(<PublicProfileScreen />);
    expect(await screen.findByText('Dit profiel kon niet worden geladen. Probeer het opnieuw.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Opnieuw proberen' })).toBeTruthy();
  });
});
