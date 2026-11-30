import { Alert } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import {
  feed,
  mockBlockUser,
  mockGetFeed,
  mockNavigate,
  mockPass,
  mockPassPause,
  mockPassResume,
  mockPauseGet,
  mockPauseSet,
  mockSend,
  mockUseSubscription,
  DiscoverDeck,
  renderDeck,
} from './deckHarness';
import { ToastProvider } from '../../../design';
import { track } from '../../../services/analytics';
import { subscribeUserBlocked } from '../../../services/safetyEvents';
import { pausedError, yourTurnError } from './fixtures';

/** The report / block sheet (the end-of-profile buttons carry the same names). */
const inSheet = () => within(screen.getByTestId('safety-overflow-sheet'));

describe('pass and Sync Signal', () => {
  it('"Not for me" passes and shows the next card', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(mockPass).toHaveBeenCalledWith('1');
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    expect(screen.getByText('8 likes left today')).toBeTruthy();
  });

  it('opens the Sync Signal sheet from the primary button and drops the profile after sending', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockSend.mockResolvedValue({});
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');
    fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    fireEvent.changeText(await screen.findByLabelText('Sync Signal message'), 'I loved your answer about travel');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(mockSend).toHaveBeenCalledWith('1', 'I loved your answer about travel');
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    // "Sync Signal sent" is a toast now, not an Alert.
    expect(await screen.findByText('Sync Signal sent. Your note is on its way to Person 1.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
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

describe('Sync Signal while your profile is paused', () => {
  const PAUSED = 'Your profile is paused — resume to like';

  const sendWhilePaused = async () => {
    mockSend.mockRejectedValue(pausedError());
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');
    fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    fireEvent.changeText(await screen.findByLabelText('Sync Signal message'), 'I loved your answer about travel');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
  };

  it('shows the paused notice (not "already sent") and stays on the same card', async () => {
    await sendWhilePaused();
    expect(await screen.findByText(PAUSED)).toBeTruthy();
    expect(screen.queryByText("You've already sent a Sync Signal to this person.")).toBeNull();
    expect(screen.queryByTestId('sync-signal-sheet')).toBeNull();
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
    expect(screen.getByText('8 likes left today')).toBeTruthy();
  });

  it('Resume calls the profile pause API with false and clears the notice', async () => {
    await sendWhilePaused();
    await screen.findByText(PAUSED);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    });
    expect(mockPauseSet).toHaveBeenCalledWith(false);
    expect(screen.queryByText(PAUSED)).toBeNull();
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
    expect(mockPassPause).not.toHaveBeenCalled();
    expect(mockPassResume).not.toHaveBeenCalled();
  });
});

describe('safety overflow', () => {
  it('offers Report and Block, both labelled with the name', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    expect(inSheet().getByRole('button', { name: 'Report Person 1' })).toBeTruthy();
    expect(inSheet().getByRole('button', { name: 'Block Person 1' })).toBeTruthy();
  });

  it('opens the report form from Report', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Report Person 1' }));
    expect(await screen.findByText('Fake profile')).toBeTruthy();
  });

  it('blocks after confirmation, emits the safety event and moves on', async () => {
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    mockBlockUser.mockResolvedValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Block Person 1' }));

    const buttons = alert.mock.calls[0]![2]!;
    await act(async () => {
      await buttons.find((b) => b.text === 'Block')!.onPress!();
    });

    expect(mockBlockUser).toHaveBeenCalledWith('1');
    expect(track).toHaveBeenCalledWith('block_submitted');
    expect(seen).toHaveBeenCalledWith('1');
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
  });

  it('a failed block shows a toast (not an Alert) and keeps the sheet open to retry', async () => {
    mockBlockUser.mockRejectedValue(new Error('offline'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Block Person 1' }));
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Block')!.onPress!();
    });

    expect(alert).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Failed to block user. Please try again.')).toBeTruthy();
    expect(screen.getByTestId('safety-overflow-sheet')).toBeTruthy();
    expect(track).not.toHaveBeenCalledWith('block_submitted');
    // Still on the same person.
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
  });

  it('has the same Report and Block as quiet text at the end of the profile, with a sentence each', async () => {
    await renderDeck();
    const end = screen.getByTestId('profile-end-actions');
    expect(within(end).getByRole('button', { name: 'Report Person 1' })).toBeTruthy();
    expect(within(end).getByRole('button', { name: 'Block Person 1' })).toBeTruthy();
    expect(within(end).getByText(/ends any chat/)).toBeTruthy();
    expect(screen.queryByTestId('safety-overflow-sheet')).toBeNull();
  });

  it('Block at the end asks first, then blocks, emits the safety event and moves on', async () => {
    const seen = jest.fn();
    subscribeUserBlocked(seen);
    mockBlockUser.mockResolvedValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderDeck();
    fireEvent.press(within(screen.getByTestId('profile-end-actions')).getByRole('button', { name: 'Block Person 1' }));
    expect(mockBlockUser).not.toHaveBeenCalled();
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Block')!.onPress!();
    });
    expect(mockBlockUser).toHaveBeenCalledWith('1');
    expect(seen).toHaveBeenCalledWith('1');
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
  });

  it('Report at the end presents only the report form: the menu sheet is never visible', async () => {
    await renderDeck();
    fireEvent.press(within(screen.getByTestId('profile-end-actions')).getByRole('button', { name: 'Report Person 1' }));
    expect(await screen.findByText('Fake profile')).toBeTruthy();
    expect(screen.queryByTestId('safety-overflow-sheet')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('safety-overflow-sheet')).toBeNull();
    expect(screen.queryByText('Fake profile')).toBeNull();
  });

  it('the dots menu still opens the menu first, and Report there opens the form on top of it', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    expect(screen.getByTestId('safety-overflow-sheet')).toBeTruthy();
    expect(screen.queryByText('Fake profile')).toBeNull();
    fireEvent.press(inSheet().getByRole('button', { name: 'Report Person 1' }));
    expect(await screen.findByText('Fake profile')).toBeTruthy();
    expect(screen.getByTestId('safety-overflow-sheet')).toBeTruthy();
  });

  it('drops a card blocked elsewhere (safety event)', async () => {
    const { emitUserBlocked } = jest.requireActual('../../../services/safetyEvents');
    await renderDeck();
    act(() => emitUserBlocked('1'));
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
  });
});

describe('end of the day and states', () => {
  it('renders Today-done with a Manage Premium link for Premium when the feed is empty, and no pause', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 4, dailyLimit: 25 });
    mockUseSubscription.mockReturnValue({ isPremium: true, status: { isFrozen: false } });
    render(<DiscoverDeck />);
    expect(await screen.findByText("That's today's set — new people tomorrow")).toBeTruthy();
    expect(screen.queryByRole('button', { name: /pause/i })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Manage Premium' }));
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
  });

  it('offers "Hide my profile" on Today-done through the profile pause API, apart from Manage Premium', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 4, dailyLimit: 25 });
    mockUseSubscription.mockReturnValue({ isPremium: true, status: { isFrozen: false } });
    render(<DiscoverDeck />);
    const toggle = await screen.findByRole('switch', { name: 'Hide my profile' });
    expect(mockPauseGet).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Manage Premium' })).toBeTruthy();

    await act(async () => {
      fireEvent(toggle, 'valueChange', true);
    });
    expect(mockPauseSet).toHaveBeenCalledWith(true);
    expect(screen.getByRole('switch', { name: 'Hide my profile' }).props.accessibilityState.checked).toBe(true);
    await act(async () => {
      fireEvent(screen.getByRole('switch', { name: 'Hide my profile' }), 'valueChange', false);
    });
    expect(mockPauseSet).toHaveBeenLastCalledWith(false);

    // The Premium freeze is a different control: never reached from the toggle.
    expect(mockPassPause).not.toHaveBeenCalled();
    expect(mockPassResume).not.toHaveBeenCalled();
  });

  it('lets a paused pass reach Premium to resume it', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 0, dailyLimit: 10 });
    mockUseSubscription.mockReturnValue({ isPremium: false, status: { isFrozen: true } });
    render(<DiscoverDeck />);
    expect(await screen.findByRole('button', { name: 'Manage Premium' })).toBeTruthy();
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

  it('offers no Premium entry to a free user on Today-done (no upsell in empty states)', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 0, dailyLimit: 10 });
    render(<DiscoverDeck />);
    expect(await screen.findByRole('button', { name: 'Open your chats' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /premium/i })).toBeNull();
    expect(screen.getByTestId('illustration', { hidden: true })).toBeTruthy();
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
