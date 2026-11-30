import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

const mockGetYourTurn = jest.fn();
jest.mock('../../api/chat', () => ({ chatApi: { getYourTurn: (...a: unknown[]) => mockGetYourTurn(...a) } }));
const mockGetSummary = jest.fn();
jest.mock('../../api/likes', () => ({ likesApi: { getSummary: (...a: unknown[]) => mockGetSummary(...a) } }));
jest.mock('../../screens/main/LikesScreen', () => ({ LikesScreen: () => null }));
jest.mock('../../screens/main/ProfileScreen', () => ({ ProfileScreen: () => null }));
jest.mock('../../screens/main/ChatScreen', () => ({ ChatScreen: () => null }));
jest.mock('../../screens/main/DiscoverScreen', () => ({ DiscoverScreen: () => null }));
jest.mock('../../components/AnalyticsConsentPrompt', () => ({ AnalyticsConsentPrompt: () => null }));
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));

import { ThemeProvider } from '../../design';
import { setLocaleForTests } from '../../i18n';
import { MainTabs } from '../MainTabs';

const Stack = createNativeStackNavigator();
/** The badge bubble is hidden from screen readers on purpose (its text is in the tab label). */
const HIDDEN = { includeHiddenElements: true };

/** MainTabs is a screen of the root stack in the app; useYourTurn needs that navigation context. */
async function renderTabs(yourTurnCount: number, likesCount = 0) {
  mockGetYourTurn.mockResolvedValue({ yourTurnCount, yourTurnCap: 6 });
  mockGetSummary.mockResolvedValue({ count: likesCount, identityVisible: false, items: [] });
  render(
    <ThemeProvider scheme="light">
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Main" component={MainTabs} />
        </Stack.Navigator>
      </NavigationContainer>
    </ThemeProvider>,
  );
  await act(async () => {});
}

describe('MainTabs glass tab bar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setLocaleForTests('en');
  });
  afterEach(() => setLocaleForTests(null));

  it('gives each tab an explicit, descriptive accessibility label and the tab role', async () => {
    await renderTabs(0);
    expect(screen.getByRole('tab', { name: 'Discover people tab' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Chats tab' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'My profile tab' })).toBeTruthy();
  });

  it('shows the visible tab titles and marks the current tab selected', async () => {
    await renderTabs(0);
    expect(screen.getByText('Discover')).toBeTruthy();
    expect(screen.getByText('Chats')).toBeTruthy();
    expect(screen.getByText('Profile')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Discover people tab' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByRole('tab', { name: 'Chats tab' }).props.accessibilityState).toMatchObject({
      selected: false,
    });
  });

  it('shows the your-turn count on the Chats tab and announces it in the label', async () => {
    await renderTabs(2);
    const chats = screen.getByRole('tab', { name: 'Chats, 2 waiting for your reply' });
    expect(chats).toBeTruthy();
    expect(screen.getByTestId('tab-badge-Chat', HIDDEN)).toHaveTextContent('2');
    // The bubble repeats the label, so screen readers skip it.
    expect(screen.getByTestId('tab-badge-Chat', HIDDEN).props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByRole('tab', { name: 'Chats tab' })).toBeNull();
  });

  it('shows no badge when nobody is waiting', async () => {
    await renderTabs(0);
    expect(screen.queryByTestId('tab-badge-Chat', HIDDEN)).toBeNull();
    expect(screen.getByRole('tab', { name: 'Chats tab' })).toBeTruthy();
  });

  it('caps a very large count at 99+', async () => {
    await renderTabs(120);
    expect(screen.getByTestId('tab-badge-Chat', HIDDEN)).toHaveTextContent('99+');
  });

  it('loads the count on focus and refreshes it on every tab press', async () => {
    await renderTabs(1);
    expect(mockGetYourTurn).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tab', { name: 'Chats, 1 waiting for your reply' })).toBeTruthy();

    mockGetYourTurn.mockResolvedValue({ yourTurnCount: 3, yourTurnCap: 6 });
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Chats, 1 waiting for your reply' }));
    });
    expect(mockGetYourTurn).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('tab', { name: 'Chats, 3 waiting for your reply' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Chats, 3 waiting for your reply' }).props.accessibilityState).toMatchObject({
      selected: true,
    });

    // Pressing the tab that is already open refreshes too.
    mockGetYourTurn.mockResolvedValue({ yourTurnCount: 0, yourTurnCap: 6 });
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Chats, 3 waiting for your reply' }));
    });
    expect(mockGetYourTurn).toHaveBeenCalledTimes(3);
    expect(screen.queryByTestId('tab-badge-Chat', HIDDEN)).toBeNull();
  });

  it('keeps the last badge when a refresh fails', async () => {
    await renderTabs(2);
    mockGetYourTurn.mockRejectedValue(new Error('offline'));
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'My profile tab' }));
    });
    expect(screen.getByRole('tab', { name: 'Chats, 2 waiting for your reply' })).toBeTruthy();
  });

  it('has four tabs in the order Discover, Likes, Chats, Profile', async () => {
    await renderTabs(0);
    const names = screen.getAllByRole('tab').map((tab) => tab.props.testID);
    expect(names).toEqual(['tab-Discover', 'tab-Likes', 'tab-Chat', 'tab-Profile']);
    expect(screen.getByText('Likes')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Likes tab' })).toBeTruthy();
  });

  it('shows no Likes badge when no like is live', async () => {
    await renderTabs(0, 0);
    expect(screen.queryByTestId('tab-badge-Likes', HIDDEN)).toBeNull();
    expect(screen.getByRole('tab', { name: 'Likes tab' })).toBeTruthy();
  });

  it('shows the like count on the Likes tab and announces it in the label', async () => {
    await renderTabs(0, 3);
    expect(screen.getByTestId('tab-badge-Likes', HIDDEN)).toHaveTextContent('3');
    expect(screen.getByRole('tab', { name: 'Likes, 3 likes waiting' })).toBeTruthy();
    expect(screen.queryByTestId('tab-badge-Chat', HIDDEN)).toBeNull();
  });

  it('uses the singular for one like', async () => {
    await renderTabs(0, 1);
    expect(screen.getByRole('tab', { name: 'Likes, 1 like waiting' })).toBeTruthy();
  });

  it('refreshes the like count on every tab press and keeps the last one on failure', async () => {
    await renderTabs(0, 1);
    expect(mockGetSummary).toHaveBeenCalledTimes(1);
    mockGetSummary.mockResolvedValue({ count: 4, identityVisible: false, items: [] });
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'My profile tab' }));
    });
    expect(mockGetSummary).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('tab', { name: 'Likes, 4 likes waiting' })).toBeTruthy();

    mockGetSummary.mockRejectedValue(new Error('offline'));
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', { name: 'Chats tab' }));
    });
    expect(screen.getByRole('tab', { name: 'Likes, 4 likes waiting' })).toBeTruthy();
  });

  it('speaks Dutch on a Dutch device', async () => {
    setLocaleForTests('nl');
    await renderTabs(1, 2);
    expect(screen.getByRole('tab', { name: 'Likes, 2 likes wachten' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Chats, 1 wacht op jouw antwoord' })).toBeTruthy();
    expect(screen.getByText('Ontdekken')).toBeTruthy();
    expect(screen.getByText('Profiel')).toBeTruthy();
  });
});
