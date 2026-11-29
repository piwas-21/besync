import { Alert } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import {
  feed,
  mockBlockUser,
  mockGetFeed,
  mockNavigate,
  mockPass,
  mockSend,
  mockUseSubscription,
  renderDeck,
} from './deckHarness';
import { ToastProvider } from '../../../design';
import { DiscoverDeck } from '../DiscoverDeck';
import { track } from '../../../services/analytics';
import { subscribeUserBlocked } from '../../../services/safetyEvents';
import { yourTurnError } from './fixtures';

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

  it('a failed block shows a toast (not an Alert) and closes the sheet so the toast is visible', async () => {
    mockBlockUser.mockRejectedValue(new Error('offline'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');
    fireEvent.press(screen.getByRole('button', { name: 'More options' }));
    fireEvent.press(screen.getByRole('button', { name: 'Block Person 1' }));
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Block')!.onPress!();
    });

    expect(alert).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Failed to block user. Please try again.')).toBeTruthy();
    expect(screen.queryByTestId('safety-overflow-sheet')).toBeNull();
    expect(track).not.toHaveBeenCalledWith('block_submitted');
    // Still on the same person.
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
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

  it('offers See Premium to a free user', async () => {
    mockGetFeed.mockResolvedValue({ profiles: [], remainingPicks: 0, dailyLimit: 10 });
    render(<DiscoverDeck />);
    fireEvent.press(await screen.findByRole('button', { name: 'See Premium' }));
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
    expect(screen.queryByRole('button', { name: 'Manage Premium' })).toBeNull();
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
