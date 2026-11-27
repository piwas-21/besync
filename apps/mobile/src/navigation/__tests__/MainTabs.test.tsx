import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';

jest.mock('../../screens/main/ProfileScreen', () => ({ ProfileScreen: () => null }));
jest.mock('../../screens/main/ChatScreen', () => ({ ChatScreen: () => null }));
jest.mock('../../screens/main/DiscoverScreen', () => ({ DiscoverScreen: () => null }));
jest.mock('../../components/AnalyticsConsentPrompt', () => ({ AnalyticsConsentPrompt: () => null }));

import { MainTabs } from '../MainTabs';

describe('MainTabs accessibility', () => {
  it('gives each tab an explicit, descriptive accessibility label', () => {
    render(
      <NavigationContainer>
        <MainTabs />
      </NavigationContainer>,
    );
    expect(screen.getByLabelText('Discover people tab')).toBeTruthy();
    expect(screen.getByLabelText('Chats tab')).toBeTruthy();
    expect(screen.getByLabelText('My profile tab')).toBeTruthy();
  });
});
