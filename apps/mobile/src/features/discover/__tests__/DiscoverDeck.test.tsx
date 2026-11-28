import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockGetFeed = jest.fn();
const mockLike = jest.fn();
const mockPass = jest.fn();
const mockGetProfile = jest.fn();
const mockGetMyProfile = jest.fn();
const mockBlockUser = jest.fn();
const mockSend = jest.fn();
const mockPause = jest.fn();
const mockUseSubscription = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('expo-av', () => ({ Audio: { Sound: { createAsync: jest.fn() } } }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../../../api/discover', () => ({
  discoveryApi: {
    getFeed: (...a: unknown[]) => mockGetFeed(...a),
    like: (...a: unknown[]) => mockLike(...a),
    pass: (...a: unknown[]) => mockPass(...a),
  },
}));
jest.mock('../../../api/profile', () => ({
  profileApi: {
    getProfile: (...a: unknown[]) => mockGetProfile(...a),
    getMyProfile: (...a: unknown[]) => mockGetMyProfile(...a),
  },
}));
jest.mock('../../../api/safety', () => ({
  safetyApi: { blockUser: (...a: unknown[]) => mockBlockUser(...a) },
  getSafetyErrorMessage: (_e: unknown, fallback: string) => fallback,
  REPORT_DESCRIPTION_MAX: 1000,
}));
jest.mock('../../../api/syncSignal', () => ({
  syncSignalApi: {
    getRemaining: jest.fn().mockResolvedValue({ remaining: 3, dailyLimit: 5, isPremium: false }),
    send: (...a: unknown[]) => mockSend(...a),
  },
}));
jest.mock('../../../services/analytics', () => ({ track: jest.fn() }));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', photoVerified: true } }),
}));
jest.mock('../../../contexts/SubscriptionContext', () => ({
  useSubscription: () => mockUseSubscription(),
}));

import { DiscoverDeck } from '../DiscoverDeck';
import { track } from '../../../services/analytics';
import { resetSafetyEvents, subscribeUserBlocked } from '../../../services/safetyEvents';
import { feedProfile, prompt, publicProfile, yourTurnError } from './fixtures';

const feed = (ids: string[], remainingPicks = 8) => ({
  profiles: ids.map((id) => feedProfile(id)),
  remainingPicks,
  dailyLimit: 10,
});

const renderDeck = async () => {
  render(<DiscoverDeck />);
  await screen.findByTestId('profile-story');
};

beforeEach(() => {
  jest.clearAllMocks();
  resetSafetyEvents();
  mockGetFeed.mockResolvedValue(feed(['1', '2']));
  mockGetProfile.mockImplementation((id: string) => Promise.resolve(publicProfile(id)));
  mockGetMyProfile.mockResolvedValue({ datingMode: 'LONG_TERM', prompts: [{ prompt: { id: 'q-a' } }] });
  mockLike.mockResolvedValue({ success: true, isMatch: false });
  mockPass.mockResolvedValue({ success: true });
  mockUseSubscription.mockReturnValue({ isPremium: false, status: { isFrozen: false }, pause: mockPause });
});

describe('DiscoverDeck story', () => {
  it('renders the first photo through expo-image with a label that names the person', async () => {
    await renderDeck();
    const hero = screen.getByLabelText('Person 1 photo 1');
    expect(hero).toBeTruthy();
    expect(hero.props.source).toEqual({ uri: 'https://img/1-1.jpg' });
    expect(screen.getByText('1 of 2 in today\'s set')).toBeTruthy();
  });

  it('shows why you two once the public profile has loaded, and hides it without reasons', async () => {
    await renderDeck();
    expect(await screen.findByText("You're both looking for: Long-term Relationship")).toBeTruthy();
    expect(screen.getByText('You both answered "Question a"')).toBeTruthy();
  });

  it('keeps the card when the public profile fails to load, with feed data only', async () => {
    mockGetProfile.mockRejectedValue({ response: { status: 500 } });
    await renderDeck();
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalled());
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
    expect(screen.queryByText('Answer a')).toBeNull();
  });

  it('skips a card whose public profile is gone (404)', async () => {
    mockGetProfile.mockImplementation((id: string) =>
      id === '1' ? Promise.reject({ response: { status: 404 } }) : Promise.resolve(publicProfile(id)),
    );
    await renderDeck();
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    expect(screen.queryByLabelText('Person 1 photo 1')).toBeNull();
  });

  it('prefetches the next card while showing the current one', async () => {
    await renderDeck();
    await waitFor(() => expect(mockGetProfile).toHaveBeenCalledWith('2'));
  });
});

describe('prompt reply and the like sheet', () => {
  it('opens the sheet from Reply and sends a prompt like with both notes', async () => {
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Reply to: Question a' }));
    expect(screen.getByText('Reply to Person 1')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'Same here!');
    fireEvent.changeText(screen.getByLabelText('Private note, only you see this'), 'ask about Rome');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });

    expect(mockLike).toHaveBeenCalledWith('1', {
      targetType: 'prompt',
      targetId: 'a',
      note: 'Same here!',
      privateNote: 'ask about Rome',
    });
    // The card moved on after the like.
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
  });

  it('announces a match and records it', async () => {
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm' });
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Reply to: Question a' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });
    expect(await screen.findByText("It's a match with Person 1!")).toBeTruthy();
    expect(track).toHaveBeenCalledWith('match_created');
  });

  it('warns about a hurtful note with "Are you sure?" and still lets it go out', async () => {
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Reply to: Question a' }));
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'you idiot');

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });
    expect(screen.getByText(/Are you sure\?/)).toBeTruthy();
    expect(mockLike).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send anyway' }));
    });
    expect(mockLike).toHaveBeenCalledWith('1', expect.objectContaining({ note: 'you idiot' }));
  });

  it('keeps the sheet open with a message when the like fails', async () => {
    mockLike.mockRejectedValue({ response: { status: 500 } });
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Reply to: Question a' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });
    expect(await screen.findByText("Couldn't send your like. Please try again.")).toBeTruthy();
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
  });

  it('shows the your-turn limit sheet with the count on a 409 YOUR_TURN_LIMIT', async () => {
    mockLike.mockRejectedValue(yourTurnError(6, 6));
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Reply to: Question a' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });
    expect(await screen.findByText('6 of 6 chats are waiting for your reply')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go to chats' }));
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Chat' });
  });

  it('sends a plain like from the action bar heart', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });
    expect(mockLike).toHaveBeenCalledWith('1', {});
  });
});

describe('photo likes', () => {
  it('sends a photo like with the photo id from the heart on a later photo', async () => {
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: "Like Person 1's photo 2" }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });
    expect(mockLike).toHaveBeenCalledWith('1', { targetType: 'photo', targetId: '1-p2' });
  });

  it('has no heart on a photo without an id', async () => {
    mockGetFeed.mockResolvedValue({
      profiles: [
        feedProfile('1', {
          photos: [
            { url: 'https://img/a.jpg', isPrimary: true, order: 0 },
            { url: 'https://img/b.jpg', isPrimary: false, order: 1 },
          ],
        }),
      ],
      remainingPicks: 5,
      dailyLimit: 10,
    });
    mockGetProfile.mockResolvedValue(
      publicProfile('1', {
        photos: [
          { url: 'https://img/a.jpg', isPrimary: true, order: 0 },
          { url: 'https://img/b.jpg', isPrimary: false, order: 1 },
        ],
        prompts: [],
      }),
    );
    await renderDeck();
    await screen.findByLabelText('Person 1 photo 2');
    expect(screen.queryByRole('button', { name: /^Like Person 1's/ })).toBeNull();
  });

  it('has a voice reply that sends a voice like with the prompt id', async () => {
    mockGetProfile.mockResolvedValue(
      publicProfile('1', { prompts: [prompt('v', { answer: '', voiceUrl: 'https://v/1.m4a', voiceDuration: 9 })] }),
    );
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Reply to voice answer: Question v' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    });
    expect(mockLike).toHaveBeenCalledWith('1', { targetType: 'voice', targetId: 'v' });
  });
});

describe('pass and Sync Signal', () => {
  it('"Not for me" passes and shows the next card', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(mockPass).toHaveBeenCalledWith('1');
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    expect(screen.getByText("2 of 2 in today's set")).toBeTruthy();
  });

  it('opens the Sync Signal sheet from the primary button and drops the profile after sending', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSend.mockResolvedValue({});
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    fireEvent.changeText(await screen.findByLabelText('Sync Signal message'), 'I loved your answer about travel');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(mockSend).toHaveBeenCalledWith('1', 'I loved your answer about travel');
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    expect(Alert.alert).toHaveBeenCalledWith('Sync Signal sent', expect.stringContaining('Person 1'));
  });

  it('shows the your-turn limit sheet when a Sync Signal gets a 409 YOUR_TURN_LIMIT', async () => {
    mockSend.mockRejectedValue(yourTurnError(6, 6));
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    fireEvent.changeText(await screen.findByLabelText('Sync Signal message'), 'I loved your answer about travel');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(await screen.findByText('6 of 6 chats are waiting for your reply')).toBeTruthy();
    expect(screen.queryByText("You've already sent a Sync Signal to this person.")).toBeNull();
  });
});

describe('safety overflow', () => {
  it('offers Report and Block, both labelled with the name', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    expect(screen.getByRole('button', { name: 'Report Person 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Block Person 1' })).toBeTruthy();
  });

  it('opens the report form from Report', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('button', { name: 'Report Person 1' }));
    expect(await screen.findByText('Fake Profile')).toBeTruthy();
  });

  it('blocks after confirmation, emits the safety event and moves on', async () => {
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    mockBlockUser.mockResolvedValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('button', { name: 'Block Person 1' }));

    const buttons = alert.mock.calls[0]![2]!;
    await act(async () => {
      await buttons.find((b) => b.text === 'Block')!.onPress!();
    });

    expect(mockBlockUser).toHaveBeenCalledWith('1');
    expect(track).toHaveBeenCalledWith('block_submitted');
    expect(seen).toHaveBeenCalledWith('1');
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
  });

  it('drops a card blocked elsewhere (safety event)', async () => {
    const { emitUserBlocked } = jest.requireActual('../../../services/safetyEvents');
    await renderDeck();
    act(() => emitUserBlocked('1'));
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
  });
});

describe('end of the day and states', () => {
  it('renders Today-done with the pause action for Premium when the feed is empty', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 4, dailyLimit: 25 });
    mockUseSubscription.mockReturnValue({ isPremium: true, status: { isFrozen: false }, pause: mockPause });
    render(<DiscoverDeck />);
    expect(await screen.findByText("That's today's set — new people tomorrow")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pause my pass' })).toBeTruthy();
  });

  it('renders Today-done when no picks remain even with cards in the feed', async () => {
    mockGetFeed.mockResolvedValue(feed(['1'], 0));
    render(<DiscoverDeck />);
    expect(await screen.findByText("That's today's set — new people tomorrow")).toBeTruthy();
    expect(screen.queryByTestId('profile-story')).toBeNull();
  });

  it('moves to Today-done after the last card is passed', async () => {
    mockGetFeed.mockResolvedValue(feed(['1']));
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(await screen.findByText("That's today's set — new people tomorrow")).toBeTruthy();
  });

  it('pauses the pass only after confirmation', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 0, dailyLimit: 25 });
    mockUseSubscription.mockReturnValue({ isPremium: true, status: { isFrozen: false }, pause: mockPause });
    mockPause.mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(<DiscoverDeck />);
    fireEvent.press(await screen.findByRole('button', { name: 'Pause my pass' }));
    expect(mockPause).not.toHaveBeenCalled();
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Pause')!.onPress!();
    });
    expect(mockPause).toHaveBeenCalledTimes(1);
  });

  it('offers Premium instead of pause to a free user', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 0, dailyLimit: 10 });
    render(<DiscoverDeck />);
    fireEvent.press(await screen.findByRole('button', { name: 'See Premium' }));
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
    expect(screen.queryByRole('button', { name: 'Pause my pass' })).toBeNull();
  });

  it('shows a retry when the feed fails and loads again on press', async () => {
    mockGetFeed.mockRejectedValueOnce(new Error('offline'));
    render(<DiscoverDeck />);
    fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('profile-story')).toBeTruthy();
    expect(mockGetFeed).toHaveBeenCalledTimes(2);
  });

  it('has the sheet content inside the like sheet only when it is open', async () => {
    await renderDeck();
    expect(screen.queryByTestId('like-sheet')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    expect(within(screen.getByTestId('like-sheet')).getByText('Like Person 1')).toBeTruthy();
  });
});
