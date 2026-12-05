import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockList = jest.fn();
let mockUserId: string | null = 'user-1';

jest.mock('@react-navigation/native', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    // Runs on mount like a focused screen.
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
  };
});
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUserId ? { id: mockUserId } : null }),
}));
jest.mock('../../../api/photos', () => ({ photosApi: { list: (...a: unknown[]) => mockList(...a) } }));
jest.mock('../../../features/discover/DiscoverDeck', () => ({
  DiscoverDeck: () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Text } = require('react-native');
    return <Text>deck</Text>;
  },
}));

import { DiscoverScreen } from '../DiscoverScreen';
import * as autoOpen from '../../../features/discover/onboardingAutoOpen';
import * as draftStore from '../../../features/onboarding/draftStore';

const { resetOnboardingAutoOpen } = autoOpen;

beforeEach(() => {
  jest.clearAllMocks();
  mockUserId = 'user-1';
  resetOnboardingAutoOpen();
});

describe('DiscoverScreen resumes unfinished setup (T-220)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends a person with photos but unfinished setup back to Onboarding instead of the deck', async () => {
    jest.spyOn(draftStore, 'hasUnfinishedOnboarding').mockResolvedValue(true);
    mockList.mockResolvedValue([{ id: 'p' }, { id: 'q' }]);
    render(<DiscoverScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Continue setup' }));
    expect(mockNavigate).toHaveBeenLastCalledWith('Onboarding');
    expect(screen.queryByText('deck')).toBeNull();
    expect(draftStore.hasUnfinishedOnboarding).toHaveBeenCalledWith('user-1');
  });

  it('opens Onboarding by itself, once, for the unfinished setup', async () => {
    jest.spyOn(draftStore, 'hasUnfinishedOnboarding').mockResolvedValue(true);
    mockList.mockResolvedValue([{ id: 'p' }]);
    render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Continue setup' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('Onboarding');
  });

  it('opens the deck once setup is finished (nothing saved)', async () => {
    jest.spyOn(draftStore, 'hasUnfinishedOnboarding').mockResolvedValue(false);
    mockList.mockResolvedValue([{ id: 'p' }]);
    render(<DiscoverScreen />);
    expect(await screen.findByText('deck')).toBeTruthy();
  });
});

describe('DiscoverScreen photo gate', () => {
  it('opens the deck once the user has a photo', async () => {
    mockList.mockResolvedValue([{ id: 'p' }]);
    render(<DiscoverScreen />);
    expect(await screen.findByText('deck')).toBeTruthy();
  });

  it('asks for a photo first and goes to edit profile', async () => {
    mockList.mockResolvedValue([]);
    render(<DiscoverScreen />);
    expect(await screen.findByText('Add a photo to start discovering')).toBeTruthy();
    expect(screen.queryByText('deck')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Add a photo' }));
    expect(mockNavigate).toHaveBeenCalledWith('EditProfile', { mode: 'edit' });
  });

  it('asks to create a profile when there is none yet (404) and the button opens Onboarding', async () => {
    mockList.mockRejectedValue({ response: { status: 404 } });
    render(<DiscoverScreen />);
    fireEvent.press(await screen.findByRole('button', { name: 'Create profile' }));
    expect(mockNavigate).toHaveBeenLastCalledWith('Onboarding');
    expect(mockNavigate).not.toHaveBeenCalledWith('EditProfile', expect.anything());
  });

  it('opens Onboarding by itself, once, when the profile is missing (no redirect loop)', async () => {
    mockList.mockRejectedValue({ response: { status: 404 } });
    const { rerender } = render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('Onboarding');
    rerender(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it('does not open Onboarding again when the screen is mounted anew for the same person', async () => {
    mockList.mockRejectedValue({ response: { status: 404 } });
    const first = render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    first.unmount();

    render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);

    // The visible button still works.
    fireEvent.press(screen.getByRole('button', { name: 'Create profile' }));
    expect(mockNavigate).toHaveBeenCalledTimes(2);
    expect(mockNavigate).toHaveBeenLastCalledWith('Onboarding');
  });

  it('does not open Onboarding by itself without a signed-in user id (and records nothing)', async () => {
    mockList.mockRejectedValue({ response: { status: 404 } });
    mockUserId = null;
    const claim = jest.spyOn(autoOpen, 'claimOnboardingAutoOpen');
    const first = render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).not.toHaveBeenCalled();
    first.unmount();

    // A second mount without a user must not open either: with a '' fallback the first mount would
    // have claimed the key and opened, so this is the guard itself being tested.
    render(<DiscoverScreen />).unmount();
    expect(mockNavigate).not.toHaveBeenCalled();
    // Nothing was recorded at all: the memory is never even asked about a missing person.
    expect(claim).not.toHaveBeenCalled();

    // A real user later still gets their one automatic open, and the same spy sees that single claim
    // (so it is shown to intercept the call the screen makes).
    mockUserId = 'user-1';
    render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(claim).toHaveBeenCalledTimes(1);
    expect(claim).toHaveBeenCalledWith('user-1');
    claim.mockRestore();
  });

  it('opens Onboarding once for a different person who signs in on the same device', async () => {
    mockList.mockRejectedValue({ response: { status: 404 } });
    const first = render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(1);
    first.unmount();

    mockUserId = 'user-2';
    const second = render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(2);
    second.unmount();

    render(<DiscoverScreen />);
    await screen.findByRole('button', { name: 'Create profile' });
    expect(mockNavigate).toHaveBeenCalledTimes(2);
  });

  it('does not open Onboarding for a missing photo or an error', async () => {
    mockList.mockResolvedValueOnce([]);
    const first = render(<DiscoverScreen />);
    await screen.findByText('Add a photo to start discovering');
    first.unmount();
    mockList.mockRejectedValueOnce({ response: { status: 500 } });
    render(<DiscoverScreen />);
    await screen.findByText("Couldn't load Discover");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('fails closed with a retry on any other error, and opens after a good retry', async () => {
    mockList.mockRejectedValueOnce({ response: { status: 500 } });
    render(<DiscoverScreen />);
    expect(await screen.findByText("Couldn't load Discover")).toBeTruthy();
    expect(screen.queryByText('deck')).toBeNull();

    mockList.mockResolvedValue([{ id: 'p' }]);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('deck')).toBeTruthy();
  });
});
