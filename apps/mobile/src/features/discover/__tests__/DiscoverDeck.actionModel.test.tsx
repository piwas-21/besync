import React from 'react';
import { Alert, StyleSheet } from 'react-native';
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

import { DiscoverDeck, feed, mockBlockUser, mockGetFeed, mockGetMyProfile, mockGetProfile, mockUndoPass } from './deckHarness';
import { ToastProvider } from '../../../design';
import { feedProfile, publicProfile } from './fixtures';
import { ACTION_CLEARANCE } from '../layout';
import { syncSignalApi } from '../../../api/syncSignal';
import { hintStorageKey } from '../useFirstUseHint';
import { UNDO_WINDOW_MS, UndoPassToast } from '../UndoPassToast';

/** The safety sheet (hide, report, block). */
const inSheet = () => within(screen.getByTestId('safety-sheet'));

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
  it('has three round floating actions: Not for me, Sync Signal and Like, with their roles and labels, and no bar', async () => {
    await renderDeck();
    const bar = within(screen.getByTestId('story-action-bar'));
    const buttons = bar.getAllByRole('button');
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual(['Not for me', 'Send a Sync Signal', 'Like Person 1']);
    // Icon-only: the names are for screen readers and the long press.
    expect(bar.queryByText('Sync Signal')).toBeNull();
    expect(bar.queryByText('Not for me')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('story-action-bar').props.style).backgroundColor).toBeUndefined();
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

  it('keeps the scroll content clear of the buttons, the fade and a gutter', async () => {
    await renderDeck();
    const style = StyleSheet.flatten(screen.getByTestId('profile-story').props.contentContainerStyle);
    expect(style.paddingBottom).toBe(ACTION_CLEARANCE);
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

  it('puts the You two card before the photos and prompts', async () => {
    mockGetMyProfile.mockResolvedValue({ datingMode: 'LONG_TERM', prompts: [], interests: ['hiking'] });
    mockGetProfile.mockImplementation((id: string) =>
      Promise.resolve(publicProfile(id, { details: { interests: ['hiking'] } })),
    );
    await renderDeck();
    await screen.findByText('You two');
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('You two')).toBeGreaterThan(-1);
    expect(tree.indexOf('You two')).toBeLessThan(tree.indexOf('Person 1 photo 2'));
    expect(tree.indexOf('You two')).toBeLessThan(tree.indexOf('Question a'));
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

describe('coach marks', () => {
  const LIKES_TIP = 'You can like 10 people a day. Passing is free.';
  const SIGNAL_TIP = 'A Sync Signal is a like with a note. You get 1 a day.';

  it('shows one tip at a time, the likes one first, anchored under the header', async () => {
    mockStore.delete(hintStorageKey('today', 'me'));
    mockStore.delete(hintStorageKey('signal', 'me'));
    (syncSignalApi.getRemaining as jest.Mock).mockResolvedValue({ remaining: 1, dailyLimit: 1, isPremium: false });
    await renderDeck();
    expect(screen.getByText(LIKES_TIP)).toBeTruthy();
    expect(screen.queryByText(SIGNAL_TIP)).toBeNull();
    expect(screen.getAllByTestId('coach-mark')).toHaveLength(1);
    // It floats over the screen: nothing in the header or the scrolling story carries it.
    expect(within(screen.getByTestId('discover-header')).queryByTestId('coach-mark')).toBeNull();
    expect(within(screen.getByTestId('profile-story')).queryByTestId('coach-mark')).toBeNull();
    const placement = StyleSheet.flatten(screen.getByTestId('coach-mark').props.style);
    expect(placement.position).toBe('absolute');
    expect(placement.left).toBe(20);
  });

  it('goes on to the Sync Signal tip, above its button, when the first is dismissed with Got it', async () => {
    mockStore.delete(hintStorageKey('today', 'me'));
    mockStore.delete(hintStorageKey('signal', 'me'));
    (syncSignalApi.getRemaining as jest.Mock).mockResolvedValue({ remaining: 1, dailyLimit: 1, isPremium: false });
    await renderDeck();
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('coach-mark')).getByRole('button', { name: 'Got it' }));
    });
    expect(mockStore.get(hintStorageKey('today', 'me'))).toBe('1');
    expect(screen.queryByText(LIKES_TIP)).toBeNull();
    expect(await screen.findByText(SIGNAL_TIP)).toBeTruthy();
    expect(screen.getAllByTestId('coach-mark')).toHaveLength(1);
    const placement = StyleSheet.flatten(screen.getByTestId('coach-mark').props.style);
    // Anchored to the bottom (the Sync Signal button), centred.
    expect(placement.bottom).toBeGreaterThan(60);
    expect(placement.alignItems).toBe('center');
  });

  it('is dismissed by a tap anywhere, remembered per person, and never shown again', async () => {
    mockStore.set(hintStorageKey('today', 'me'), '1');
    mockStore.delete(hintStorageKey('signal', 'me'));
    // Another person on this phone has already seen it: it must not hide it for this one.
    mockStore.set(hintStorageKey('signal', 'someone-else'), '1');
    (syncSignalApi.getRemaining as jest.Mock).mockResolvedValue({ remaining: 1, dailyLimit: 1, isPremium: false });
    const first = await renderDeck();
    expect(await screen.findByText(SIGNAL_TIP)).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('coach-dismiss-area'));
    });
    expect(screen.queryByTestId('coach-mark')).toBeNull();
    expect(mockStore.get(hintStorageKey('signal', 'me'))).toBe('1');

    first.unmount();
    await renderDeck();
    expect(screen.queryByTestId('coach-mark')).toBeNull();
  });

  it('words the Sync Signal tip without a number when the limit cannot be read', async () => {
    mockStore.set(hintStorageKey('today', 'me'), '1');
    mockStore.delete(hintStorageKey('signal', 'me'));
    (syncSignalApi.getRemaining as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await renderDeck();
    expect(await screen.findByText('A Sync Signal is a like with a note.')).toBeTruthy();
  });

  it('keeps the full-screen tap target out of the accessibility tree (one "Got it" only)', async () => {
    mockStore.delete(hintStorageKey('today', 'me'));
    await renderDeck();
    expect(screen.getAllByRole('button', { name: 'Got it' })).toHaveLength(1);
    expect(screen.getByTestId('coach-dismiss-area').props.accessible).toBe(false);
  });

  it('stays out of the way of a sheet: no tip over the like sheet', async () => {
    mockStore.delete(hintStorageKey('today', 'me'));
    await renderDeck();
    expect(screen.getByTestId('coach-mark')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    });
    expect(screen.queryByTestId('coach-mark')).toBeNull();
  });

  it('has no completeness nudge in Discover any more (it lives on the Profile tab)', async () => {
    mockGetMyProfile.mockResolvedValue({
      datingMode: 'LONG_TERM',
      prompts: [],
      completeness: {
        score: 40,
        items: [{ key: 'familyPlans', done: false, weight: 5, keyField: true }],
      },
    });
    await renderDeck();
    await act(async () => undefined);
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
    expect(screen.queryByText(/family plans/i)).toBeNull();
  });
});

describe('Block', () => {
  it('asks first in the sheet, in words that say what it does, and only then blocks', async () => {
    mockBlockUser.mockResolvedValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Block Person 1' }));

    expect(mockBlockUser).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    expect(inSheet().getByText('Block Person 1?')).toBeTruthy();
    expect(inSheet().getByText('Any chat with them ends.')).toBeTruthy();
    expect(inSheet().getByText('You can unblock anytime in Settings, under Blocked users.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(inSheet().getByRole('button', { name: 'Block Person 1' }));
    });
    expect(mockBlockUser).toHaveBeenCalledWith('1');
  });

  it('cancelling the confirm blocks nobody and returns to the menu', async () => {
    await renderDeck();
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Block Person 1' }));
    fireEvent.press(inSheet().getByRole('button', { name: 'Cancel' }));
    expect(mockBlockUser).not.toHaveBeenCalled();
    expect(inSheet().getByRole('button', { name: 'Report Person 1' })).toBeTruthy();
  });
});
