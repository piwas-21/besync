import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import {
  mockGetFeed,
  mockGetProfile,
  mockLike,
  mockNavigate,
  mockPass,
  mockPassPause,
  mockPassResume,
  mockPauseSet,
  DiscoverDeck,
  renderDeck,
} from './deckHarness';
import { ToastProvider } from '../../../design';
import { track } from '../../../services/analytics';
import { feedProfile, pausedError, prompt, publicProfile, yourTurnError } from './fixtures';

describe('DiscoverDeck story', () => {
  it('renders the first photo through expo-image with a label that names the person', async () => {
    await renderDeck();
    const hero = screen.getByLabelText('Person 1 photo 1');
    expect(hero).toBeTruthy();
    expect(hero.props.source).toEqual({ uri: 'https://img/1-1.jpg' });
    expect(screen.getByText('8 likes left today')).toBeTruthy();
  });

  it('does not say the intention a second time: the hero badge has it, so an intention-only match has no card', async () => {
    await renderDeck();
    await screen.findByText('Answer a');
    expect(screen.getByLabelText('Looking for: Long-term relationship')).toBeTruthy();
    expect(screen.queryByTestId('you-two')).toBeNull();
    expect(screen.queryByText("You're both looking for: Long-term relationship")).toBeNull();
    // Answering the same prompt question is not a shared trait: it never shows beside a real reason.
    expect(screen.queryByText('You both answered "Question a"')).toBeNull();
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
    fireEvent.press(await screen.findByRole('button', { name: 'Like the answer to: Question a' }));
    expect(screen.getByText('Reply to Person 1')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'Same here!');
    fireEvent.changeText(screen.getByLabelText('Private note, only you see this'), 'ask about Rome');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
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
    fireEvent.press(await screen.findByRole('button', { name: 'Like the answer to: Question a' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(await screen.findByText('You and Person 1 like each other')).toBeTruthy();
    expect(track).toHaveBeenCalledWith('match_created');
  });

  it('warns about a hurtful note with "Are you sure?" and still lets it go out', async () => {
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Like the answer to: Question a' }));
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'you idiot');

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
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
    fireEvent.press(await screen.findByRole('button', { name: 'Like the answer to: Question a' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(await screen.findByText("Couldn't send your like. Please try again.")).toBeTruthy();
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
  });

  it('tells the person when the profile is gone (404) before moving on', async () => {
    mockLike.mockRejectedValue({ response: { status: 404 } });
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Like the answer to: Question a' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(await screen.findByText('This profile is no longer available.')).toBeTruthy();
    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
  });

  it('shows the your-turn limit sheet with the count on a 409 YOUR_TURN_LIMIT', async () => {
    mockLike.mockRejectedValue(yourTurnError(6, 6));
    await renderDeck();
    fireEvent.press(await screen.findByRole('button', { name: 'Like the answer to: Question a' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(await screen.findByText('6 of 6 chats are waiting for your reply')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go to chats' }));
    expect(mockNavigate).toHaveBeenCalledWith('Main', { screen: 'Chat' });
  });

  describe('while your profile is paused (409 PROFILE_PAUSED)', () => {
    const PAUSED = 'Your profile is paused — resume to like';

    const likeWhilePaused = async () => {
      mockLike.mockRejectedValue(pausedError());
      render(
        <ToastProvider>
          <DiscoverDeck />
        </ToastProvider>,
      );
      await screen.findByTestId('profile-story');
      fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
      });
    };

    it('shows the notice and stays on the same card (no advance, no removal, no pass)', async () => {
      await likeWhilePaused();
      expect(await screen.findByText(PAUSED)).toBeTruthy();
      expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
      expect(screen.queryByLabelText('Person 2 photo 1')).toBeNull();
      expect(screen.getByText('8 likes left today')).toBeTruthy();
      expect(mockPass).not.toHaveBeenCalled();
      // Not the generic failure copy, and the like sheet is closed.
      expect(screen.queryByText("Couldn't send your like. Please try again.")).toBeNull();
      expect(screen.queryByTestId('like-sheet')).toBeNull();
    });

    it('Resume turns the profile pause off, hides the notice and keeps the card', async () => {
      await likeWhilePaused();
      await screen.findByText(PAUSED);
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
      });
      expect(mockPauseSet).toHaveBeenCalledWith(false);
      expect(screen.queryByText(PAUSED)).toBeNull();
      expect(await screen.findByText('Your profile is visible again. You can like now.')).toBeTruthy();
      expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
      expect(mockPassPause).not.toHaveBeenCalled();
      expect(mockPassResume).not.toHaveBeenCalled();
    });

    it('keeps the notice and shows an error toast when Resume fails', async () => {
      mockPauseSet.mockRejectedValue(new Error('offline'));
      await likeWhilePaused();
      await screen.findByText(PAUSED);
      await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
      });
      expect(screen.getByText(PAUSED)).toBeTruthy();
      expect(await screen.findByText("Couldn't change this. Please try again.")).toBeTruthy();
    });

    it('"Not now" closes the notice without resuming', async () => {
      await likeWhilePaused();
      await screen.findByText(PAUSED);
      fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
      expect(screen.queryByText(PAUSED)).toBeNull();
      expect(mockPauseSet).not.toHaveBeenCalled();
    });
  });

  it('sends a plain like from the action bar heart', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(mockLike).toHaveBeenCalledWith('1', {});
  });
});

describe('photo likes', () => {
  it('sends a photo like with the photo id from the heart on a later photo', async () => {
    await renderDeck();
    // Let the public profile land first: the cards are settled by then.
    await screen.findByText('Answer a');
    fireEvent.press(await screen.findByRole('button', { name: 'Like photo 2 of 2' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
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
    fireEvent.press(await screen.findByRole('button', { name: 'Like the voice answer to: Question v' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send like' }));
    });
    expect(mockLike).toHaveBeenCalledWith('1', { targetType: 'voice', targetId: 'v' });
  });
});

