import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

const mockCreateConversation = jest.fn();
jest.mock('../../../api/chat', () => ({
  chatApi: { createConversation: (...a: unknown[]) => mockCreateConversation(...a) },
}));

import {
  feed,
  mockGetFeed,
  mockLike,
  mockNavigate,
  mockSend,
  DiscoverDeck,
  renderDeck,
} from './deckHarness';
import { ToastProvider } from '../../../design';

const openLikeSheet = async () => {
  await renderDeck();
  fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
  await screen.findByTestId('like-sheet');
};

describe('match moment in the deck', () => {
  const opening = {
    fromUserId: 'me',
    note: 'Love this',
    target: { type: 'photo', id: '1-p2' },
    item: { type: 'photo', url: 'https://img/1-2.jpg' },
  };

  it('opens a calm full-screen card with both buttons, and "Say hi" opens the chat', async () => {
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm-1', openingContext: opening });
    mockCreateConversation.mockResolvedValue({ conversationId: 'c-1' });
    await openLikeSheet();
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'Love this');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });

    const card = await screen.findByTestId('match-moment');
    expect(within(card).getByText('You and Person 1 like each other')).toBeTruthy();
    expect(within(card).getByText('“Love this”')).toBeTruthy();
    expect(within(card).getByText('You liked this')).toBeTruthy();
    // The old three-second banner is gone.
    expect(screen.queryByTestId('match-banner')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Say hi' }));
    });
    expect(mockCreateConversation).toHaveBeenCalledWith('m-1');
    expect(mockNavigate).toHaveBeenCalledWith('ChatThread', {
      conversationId: 'c-1',
      otherUserId: '1',
      otherUserName: 'Person 1',
      otherUserPhotoUrl: 'https://img/1-1.jpg',
    });
    expect(screen.queryByTestId('match-moment')).toBeNull();
  });

  it('"Keep looking" closes the card and shows the next person', async () => {
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm-1' });
    await openLikeSheet();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    await screen.findByTestId('match-moment');
    fireEvent.press(screen.getByRole('button', { name: 'Keep looking' }));
    expect(screen.queryByTestId('match-moment')).toBeNull();
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    expect(mockCreateConversation).not.toHaveBeenCalled();
  });

  it('falls back to the chat list when the conversation cannot be opened', async () => {
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm-1' });
    mockCreateConversation.mockRejectedValue(new Error('offline'));
    await openLikeSheet();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    await screen.findByTestId('match-moment');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Say hi' }));
    });
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Chat' });
  });

  it('still shows the match when it was the last card of the day', async () => {
    mockGetFeed.mockResolvedValue(feed(['1'], 1));
    mockLike.mockResolvedValue({ success: true, isMatch: true, matchId: 'm-1' });
    await openLikeSheet();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(await screen.findByTestId('match-moment')).toBeTruthy();
  });
});

describe('item like in the deck', () => {
  it('sends the liked photo along when the comment goes as a Sync Signal (T-214)', async () => {
    mockSend.mockResolvedValue({});
    await renderDeck();
    await screen.findByText('Answer a');
    fireEvent.press(await screen.findByRole('button', { name: 'Like photo 2 of 2' }));
    await screen.findByTestId('like-sheet');
    await act(async () => {});
    fireEvent(screen.getByRole('switch', { name: 'Send as a Sync Signal' }), 'valueChange', true);
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'Where is this? I want to go');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(mockSend).toHaveBeenCalledWith('1', 'Where is this? I want to go', { targetType: 'photo', targetId: '1-p2' });
    expect(mockLike).not.toHaveBeenCalled();
  });

  it('sends the liked photo with the comment from the sheet on a photo card', async () => {
    await renderDeck();
    // Let the public profile land first: the cards are settled by then.
    await screen.findByText('Answer a');
    fireEvent.press(await screen.findByRole('button', { name: 'Like photo 2 of 2' }));
    await screen.findByTestId('like-sheet');
    expect(screen.getByTestId('like-item-photo')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'Where is this?');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(mockLike).toHaveBeenCalledWith('1', { targetType: 'photo', targetId: '1-p2', note: 'Where is this?' });
  });

  it('sends the comment as a Sync Signal when the switch is on, and moves to the next person', async () => {
    mockSend.mockResolvedValue({});
    render(
      <ToastProvider>
        <DiscoverDeck />
      </ToastProvider>,
    );
    await screen.findByTestId('profile-story');
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await screen.findByTestId('like-sheet');
    await act(async () => {});
    fireEvent(screen.getByRole('switch', { name: 'Send as a Sync Signal' }), 'valueChange', true);
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'I loved your answer about travel');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(mockSend).toHaveBeenCalledWith('1', 'I loved your answer about travel', undefined);
    expect(mockLike).not.toHaveBeenCalled();
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    expect(await screen.findByText('Sync Signal sent. Your note is on its way to Person 1.')).toBeTruthy();
  });

  it('keeps the sheet and the card when the Sync Signal limit is reached', async () => {
    mockSend.mockRejectedValue({ response: { status: 429 } });
    await openLikeSheet();
    await act(async () => {});
    fireEvent(screen.getByRole('switch', { name: 'Send as a Sync Signal' }), 'valueChange', true);
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'I loved your answer about travel');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
    expect(screen.getByText("You've used today's Sync Signals. They refresh tomorrow.", { exact: false })).toBeTruthy();
    expect(screen.getByTestId('like-sheet')).toBeTruthy();
  });
});

describe('loading and the end of the day', () => {
  afterEach(() => jest.useRealTimers());

  it('shows the layout-shaped skeleton only after 300 ms of loading', async () => {
    jest.useFakeTimers();
    mockGetFeed.mockReturnValue(new Promise(() => undefined));
    render(<DiscoverDeck />);
    expect(screen.getByLabelText('Finding people for you')).toBeTruthy();
    expect(screen.queryByTestId('deck-skeleton')).toBeNull();
    act(() => jest.advanceTimersByTime(299));
    expect(screen.queryByTestId('deck-skeleton')).toBeNull();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByTestId('deck-skeleton')).toBeTruthy();
  });

  it('shows when the next people arrive, and no upsell', async () => {
    mockGetFeed.mockResolvedValue(feed(['1'], 0));
    render(<DiscoverDeck />);
    const line = await screen.findByTestId('reset-time');
    expect(line.props.children).toBe('New people at midnight');
    expect(screen.queryByText('Manage Premium')).toBeNull();
    expect(screen.queryByText(/upgrade|get premium/i)).toBeNull();
  });
});
