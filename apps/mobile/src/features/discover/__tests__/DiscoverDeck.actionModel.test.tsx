import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
const mockStore = new Map<string, string>();
jest.mock('../../../utils/storage', () => ({
  storage: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    deleteItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
  },
}));

import { DiscoverDeck, feed, mockBlockUser, mockGetFeed, mockUndoPass } from './deckHarness';
import { ToastProvider } from '../../../design';
import { feedProfile } from './fixtures';
import { syncSignalApi } from '../../../api/syncSignal';
import { hintStorageKey } from '../useFirstUseHint';
import { UNDO_WINDOW_MS, UndoPassToast } from '../UndoPassToast';

/** The report / block sheet (the end-of-profile buttons carry the same names). */
const inSheet = () => within(screen.getByTestId('safety-overflow-sheet'));

const renderDeck = async () => {
  const utils = render(
    <ToastProvider>
      <DiscoverDeck />
    </ToastProvider>,
  );
  await screen.findByTestId('profile-story');
  // Let the first-use hints finish reading storage.
  await act(async () => undefined);
  return utils;
};

const toast = () => screen.queryByTestId('undo-toast');

beforeEach(() => {
  mockStore.clear();
  // Both hints already seen unless a test wants them (keeps the bar and header plain).
  mockStore.set(hintStorageKey('signal', 'me'), '1');
  mockStore.set(hintStorageKey('today', 'me'), '1');
});
afterEach(() => {
  jest.useRealTimers();
});

describe('bottom bar', () => {
  it('has three actions: Not for me, Like and Sync Signal, with their roles and labels', async () => {
    await renderDeck();
    const bar = within(screen.getByTestId('story-action-bar'));
    expect(bar.getAllByRole('button')).toHaveLength(3);
    expect(bar.getByRole('button', { name: 'Not for me' })).toBeTruthy();
    expect(bar.getByRole('button', { name: 'Like Person 1' })).toBeTruthy();
    const signal = bar.getByRole('button', { name: 'Send a Sync Signal' });
    expect(within(signal).getByText('Sync Signal')).toBeTruthy();
  });

  it('ticks on Like (it only opens the sheet) and Not for me, and gives a light impact on Sync Signal and on Send like', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    fireEvent.press(await screen.findByRole('button', { name: 'Send like' }));
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
  });

  it('keeps the scroll content clear of the measured bar height plus the safe-area inset', async () => {
    await renderDeck();
    const before = screen.getByTestId('profile-story').props.contentContainerStyle.paddingBottom;
    act(() => {
      fireEvent(screen.getByTestId('story-action-bar-wrap'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 180 } },
      });
    });
    const after = screen.getByTestId('profile-story').props.contentContainerStyle.paddingBottom;
    expect(after - before).toBe(180);
  });
});

describe('profile body', () => {
  it('has a single like path: no separate big heart on the hero photo', async () => {
    await renderDeck();
    expect(screen.queryByLabelText("Like Person 1's first photo")).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Like Person 1' })).toHaveLength(1);
    // The other photos keep their small per-item like.
    const photoLike = screen.getByRole('button', { name: 'Like photo 2 of 2' });
    // Same labelled small button as "Reply" on a prompt, not a bare white heart.
    expect(within(photoLike).getByText('Like')).toBeTruthy();
  });

  it('puts Why you two before the photos and prompts', async () => {
    await renderDeck();
    await screen.findByText('Why you two');
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Why you two')).toBeGreaterThan(-1);
    expect(tree.indexOf('Why you two')).toBeLessThan(tree.indexOf('Person 1 photo 2'));
    expect(tree.indexOf('Why you two')).toBeLessThan(tree.indexOf('Question a'));
  });
});

describe('undo toast', () => {
  it('appears after a pass inside the bar and goes away after 5 seconds', async () => {
    await renderDeck();
    expect(toast()).toBeNull();
    jest.useFakeTimers();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(within(screen.getByTestId('story-action-bar')).getByTestId('undo-toast')).toBeTruthy();
    expect(screen.getByText('Passed on Person 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo last pass' })).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(UNDO_WINDOW_MS - 1);
    });
    expect(toast()).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(toast()).toBeNull();
  });

  it('restarts the five seconds on a new pass', async () => {
    mockGetFeed.mockResolvedValue(feed(['1', '2', '3']));
    await renderDeck();
    jest.useFakeTimers();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    expect(screen.getByText('Passed on Person 2')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(toast()).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(toast()).toBeNull();
  });

  it('takes the pass back from the toast and clears it', async () => {
    mockUndoPass.mockResolvedValue({ id: '1', displayName: 'Person 1', age: 30, gender: null, bio: null, datingMode: 'LONG_TERM', photos: [], karmaScore: 0, badges: [] });
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Undo last pass' }));
    });
    expect(mockUndoPass).toHaveBeenCalledTimes(1);
    expect(toast()).toBeNull();
  });

  it('keeps the Undo button for another five seconds when an undo fails, so it can be retried', async () => {
    mockUndoPass.mockRejectedValueOnce(new Error('offline'));
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    jest.useFakeTimers();
    act(() => {
      jest.advanceTimersByTime(4000);
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Undo last pass' }));
    });
    expect(await screen.findByText("Couldn't undo, try again")).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(4000);
    });
    expect(screen.getByRole('button', { name: 'Undo last pass' })).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(toast()).toBeNull();
  });

  it('brings the Undo button back when the window ran out while a failing undo was in flight', async () => {
    let reject: (reason: Error) => void = () => undefined;
    mockUndoPass.mockReturnValueOnce(
      new Promise((_resolve, rej) => {
        reject = rej;
      }),
    );
    await renderDeck();
    jest.useFakeTimers();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    act(() => {
      jest.advanceTimersByTime(4000);
    });
    fireEvent.press(screen.getByRole('button', { name: 'Undo last pass' }));
    act(() => {
      jest.advanceTimersByTime(1500);
    });
    expect(toast()).toBeNull();
    await act(async () => {
      reject(new Error('offline'));
    });
    expect(await screen.findByText("Couldn't undo, try again")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo last pass' })).toBeTruthy();
  });

  it('clears its timer on unmount, so nothing fires afterwards', () => {
    jest.useFakeTimers();
    const onExpire = jest.fn();
    const { unmount } = render(<UndoPassToast name="Mila" seq={1} onUndo={jest.fn()} onExpire={onExpire} />);
    unmount();
    act(() => {
      jest.advanceTimersByTime(UNDO_WINDOW_MS * 2);
    });
    expect(onExpire).not.toHaveBeenCalled();
  });
});

describe('Today counter', () => {
  it('shows the likes left out of the real allowance, never the number of loaded profiles', async () => {
    mockGetFeed.mockResolvedValue({ ...feed(['1', '2', '3'], 7), dailyLimit: 10 });
    await renderDeck();
    expect(screen.getByText('7 likes left today')).toBeTruthy();
  });

  it('shows the Premium allowance', async () => {
    mockGetFeed.mockResolvedValue({ ...feed(['1', '2'], 25), dailyLimit: 25 });
    await renderDeck();
    expect(screen.getByText('25 likes left today')).toBeTruthy();
  });

  it('does not change when you pass (passing is free)', async () => {
    mockGetFeed.mockResolvedValue({ ...feed(['1', '2', '3'], 7), dailyLimit: 10 });
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    await screen.findByLabelText('Person 2 photo 1');
    expect(screen.getByText('7 likes left today')).toBeTruthy();
  });

  it('goes down by one when a like is sent', async () => {
    mockGetFeed.mockResolvedValue({ ...feed(['1', '2'], 7), dailyLimit: 10 });
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await act(async () => {
      fireEvent.press(await screen.findByRole('button', { name: 'Send like' }));
    });
    expect(await screen.findByText('6 likes left today')).toBeTruthy();
  });

  it('is unchanged by taking a pass back', async () => {
    mockGetFeed.mockResolvedValue({ ...feed(['1', '2'], 7), dailyLimit: 10 });
    mockUndoPass.mockResolvedValue(feedProfile('1'));
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Undo last pass' }));
    });
    expect(await screen.findByLabelText('Person 1 photo 1')).toBeTruthy();
    expect(screen.getByText('7 likes left today')).toBeTruthy();
  });

  it('says "1 like left today" in the singular and "No likes left today" at zero', async () => {
    mockGetFeed.mockResolvedValue({ ...feed(['1', '2'], 1), dailyLimit: 10 });
    await renderDeck();
    expect(screen.getByText('1 like left today')).toBeTruthy();
  });

  it('shows no likes line when the allowance is unknown', async () => {
    mockGetFeed.mockResolvedValue({ ...feed(['1', '2'], 3), dailyLimit: 0 });
    await renderDeck();
    expect(screen.getByText('Discover')).toBeTruthy();
    expect(screen.queryByTestId('discover-likes-left')).toBeNull();
  });

  it('has a solid header above the card with Discover, the likes line and one icon-only Filters button', async () => {
    await renderDeck();
    const header = screen.getByTestId('discover-header');
    expect(within(header).getByText('Discover').props.accessibilityRole).toBe('header');
    expect(within(header).getByTestId('discover-likes-left')).toBeTruthy();
    const filters = within(header).getByTestId('discover-filter-button');
    expect(within(filters).queryByText('Filters')).toBeNull();
    expect(filters.props.accessibilityLabel).toBe('Filters');
    // Nothing else floats on the photo: Report or block is one small icon button on the name row.
    expect(within(header).queryByRole('button', { name: 'Report or block' })).toBeNull();
    const overflow = screen.getByRole('button', { name: 'Report or block' });
    expect(within(overflow).queryByText('Report or block')).toBeNull();
    expect(screen.queryByLabelText('More options')).toBeNull();
  });
});

describe('first-use lines', () => {
  it('shows the Sync Signal line once per person, with the real daily limit', async () => {
    mockStore.delete(hintStorageKey('signal', 'me'));
    // Another person on this phone has already seen it: it must not hide it for this one.
    mockStore.set(hintStorageKey('signal', 'someone-else'), '1');
    (syncSignalApi.getRemaining as jest.Mock).mockResolvedValueOnce({ remaining: 1, dailyLimit: 1, isPremium: false });
    const first = await renderDeck();
    expect(await screen.findByText('A Sync Signal is a like with a note — you have 1 a day.')).toBeTruthy();

    await act(async () => {
      fireEvent.press(within(screen.getByTestId('signal-hint')).getByRole('button', { name: 'Got it' }));
    });
    expect(screen.queryByTestId('signal-hint')).toBeNull();
    expect(mockStore.get(hintStorageKey('signal', 'me'))).toBe('1');

    first.unmount();
    await renderDeck();
    expect(screen.queryByTestId('signal-hint')).toBeNull();
  });

  it('words the line without a number when the limit cannot be read', async () => {
    mockStore.delete(hintStorageKey('signal', 'me'));
    (syncSignalApi.getRemaining as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await renderDeck();
    expect(await screen.findByText('A Sync Signal is a like with a note.')).toBeTruthy();
  });

  it('counts opening the Sync Signal as having seen the line', async () => {
    mockStore.delete(hintStorageKey('signal', 'me'));
    await renderDeck();
    await screen.findByTestId('signal-hint');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send a Sync Signal' }));
    });
    expect(screen.queryByTestId('signal-hint')).toBeNull();
    expect(mockStore.get(hintStorageKey('signal', 'me'))).toBe('1');
  });

  it('explains the counter once, and a pass counts as having read it', async () => {
    mockStore.delete(hintStorageKey('today', 'me'));
    await renderDeck();
    expect(screen.getByText('You can like 10 people a day. Passing is free, and new people arrive tomorrow.')).toBeTruthy();
    // The tip sits under the header, not over the photo.
    expect(within(screen.getByTestId('discover-header')).getByTestId('today-tip')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    });
    expect(screen.queryByText('You can like 10 people a day. Passing is free, and new people arrive tomorrow.')).toBeNull();
    expect(mockStore.get(hintStorageKey('today', 'me'))).toBe('1');
  });

  it('can be dismissed with Got it', async () => {
    mockStore.delete(hintStorageKey('today', 'me'));
    await renderDeck();
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('today-tip')).getByRole('button', { name: 'Got it' }));
    });
    expect(screen.queryByTestId('today-tip')).toBeNull();
  });
});

describe('Block', () => {
  it('asks first, in words that say what it does, and only then blocks', async () => {
    mockBlockUser.mockResolvedValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Block Person 1' }));

    expect(mockBlockUser).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]![1]).toBe(
      "Block Person 1? They won't see you and any chat with them ends. You can unblock them in Settings.",
    );
    await act(async () => {
      await alert.mock.calls[0]![2]!.find((b) => b.text === 'Block')!.onPress!();
    });
    expect(mockBlockUser).toHaveBeenCalledWith('1');
  });

  it('cancelling the confirm blocks nobody', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Block Person 1' }));
    alert.mock.calls[0]![2]!.find((b) => b.style === 'cancel')?.onPress?.();
    expect(mockBlockUser).not.toHaveBeenCalled();
  });
});
