import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

const mockAuth = { isAuthenticated: true, isRestoring: false };
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../../api/appVersion', () => ({
  isUpdateRequired: () => false,
  subscribeUpdateRequired: () => () => undefined,
}));
jest.mock('../PushTapHandler', () => ({ PushTapHandler: () => null }));

// Every screen is a stand-in that prints its name: this test is about which routes exist where.
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../MainTabs', () => ({ MainTabs: require('./stubScreen').stubScreen('Main') }));
jest.mock('../AuthStack', () => ({ AuthStack: require('./stubScreen').stubScreen('Auth') }));
jest.mock('../../screens/onboarding/OnboardingFlow', () => ({ OnboardingFlow: require('./stubScreen').stubScreen('Onboarding') }));
jest.mock('../../screens/main/LikesReceivedScreen', () => ({ LikesReceivedScreen: require('./stubScreen').stubScreen('LikesReceived') }));
jest.mock('../../screens/main/VaultScreen', () => ({ VaultScreen: require('./stubScreen').stubScreen('Vault') }));
jest.mock('../../screens/main/EditProfileScreen', () => ({ EditProfileScreen: require('./stubScreen').stubScreen('EditProfile') }));
jest.mock('../../screens/main/EditPromptsScreen', () => ({ EditPromptsScreen: require('./stubScreen').stubScreen('EditPrompts') }));
jest.mock('../../screens/main/ChatThreadScreen', () => ({ ChatThreadScreen: require('./stubScreen').stubScreen('ChatThread') }));
jest.mock('../../screens/main/SettingsScreen', () => ({ SettingsScreen: require('./stubScreen').stubScreen('Settings') }));
jest.mock('../../screens/main/BlockedUsersScreen', () => ({ BlockedUsersScreen: require('./stubScreen').stubScreen('BlockedUsers') }));
jest.mock('../../screens/main/PublicProfileScreen', () => ({ PublicProfileScreen: require('./stubScreen').stubScreen('PublicProfile') }));
jest.mock('../../screens/main/SyncSignalsScreen', () => ({ SyncSignalsScreen: require('./stubScreen').stubScreen('SyncSignals') }));
jest.mock('../../screens/main/PremiumScreen', () => ({ PremiumScreen: require('./stubScreen').stubScreen('Premium') }));
jest.mock('../../screens/legal/TermsOfServiceScreen', () => ({ TermsOfServiceScreen: require('./stubScreen').stubScreen('Terms') }));
jest.mock('../../screens/legal/PrivacyPolicyScreen', () => ({ PrivacyPolicyScreen: require('./stubScreen').stubScreen('Privacy') }));
jest.mock('../../screens/verification/VerificationScreen', () => ({ VerificationScreen: require('./stubScreen').stubScreen('Verification') }));
jest.mock('../../screens/UpdateRequiredScreen', () => ({ UpdateRequiredScreen: require('./stubScreen').stubScreen('UpdateRequired') }));

import { RootNavigator } from '../RootNavigator';
import { navigationRef } from '../navigationRef';
import { setLocaleForTests } from '../../i18n';

async function renderRoot() {
  render(<RootNavigator />);
  await act(async () => undefined);
}

describe('RootNavigator', () => {
  beforeEach(() => setLocaleForTests('en'));
  afterEach(() => {
    mockAuth.isAuthenticated = true;
    setLocaleForTests(null);
  });

  it('opens Onboarding while signed in (the needs-profile gate can reach it)', async () => {
    await renderRoot();
    expect(screen.getByText('screen:Main')).toBeTruthy();
    await act(async () => navigationRef.navigate('Onboarding'));
    expect(screen.getByText('screen:Onboarding')).toBeTruthy();
  });

  it('registers People who liked you with its own header title', async () => {
    await renderRoot();
    await act(async () => navigationRef.navigate('LikesReceived'));
    expect(screen.getByText('screen:LikesReceived')).toBeTruthy();
    expect(navigationRef.getCurrentOptions()).toMatchObject({ headerShown: true, headerTitle: 'People who liked you' });
  });

  it('keeps Onboarding out of the signed-out stack', async () => {
    mockAuth.isAuthenticated = false;
    await renderRoot();
    expect(screen.getByText('screen:Auth')).toBeTruthy();
    expect(navigationRef.getRootState()?.routeNames).not.toContain('Onboarding');
  });
});
