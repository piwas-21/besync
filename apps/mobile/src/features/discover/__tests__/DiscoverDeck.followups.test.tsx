import { StyleSheet } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { DiscoverDeck, mockLike, mockPass } from './deckHarness';
import { ToastProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import { sameLikeTarget } from '../likeTarget';

const pausedError = () => ({
  response: { status: 409, data: { code: 'PROFILE_PAUSED', message: 'Profile paused' } },
});

const renderToasted = async () => {
  render(
    <ToastProvider>
      <DiscoverDeck />
    </ToastProvider>,
  );
  await screen.findByTestId('profile-story');
};

const send = async () => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  });
};

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('a like refused while paused keeps its notes', () => {
  const likeWithNotes = async () => {
    mockLike.mockRejectedValueOnce(pausedError());
    await renderToasted();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'I like your hiking photos');
    fireEvent.changeText(screen.getByLabelText('Private note, only you see this'), 'ask about Spain');
    await send();
    await screen.findByText('Your profile is paused — resume to like');
  };

  it('closes the sheet, shows the notice, keeps the card, and prefills both notes on reopening', async () => {
    await likeWithNotes();
    expect(screen.queryByTestId('like-sheet')).toBeNull();
    expect(screen.getByLabelText('Person 1 photo 1')).toBeTruthy();
    expect(mockLike).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    expect(screen.getByLabelText('Note to Person 1').props.value).toBe('I like your hiking photos');
    expect(screen.getByLabelText('Private note, only you see this').props.value).toBe('ask about Spain');
    // Never sent by itself.
    expect(mockLike).toHaveBeenCalledTimes(1);
  });

  it('sends the prefilled notes when the person presses Send, and starts empty on the next card', async () => {
    await likeWithNotes();
    mockLike.mockResolvedValueOnce({ success: true, isMatch: false });
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await send();
    expect(mockLike).toHaveBeenLastCalledWith(
      '1',
      expect.objectContaining({ note: 'I like your hiking photos', privateNote: 'ask about Spain' }),
    );

    expect(await screen.findByLabelText('Person 2 photo 1')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 2' }));
    expect(screen.getByLabelText('Note to Person 2').props.value).toBe('');
    expect(screen.getByLabelText('Private note, only you see this').props.value).toBe('');
  });

  it('keeps edits made to the prefilled notes when the sheet is closed without sending', async () => {
    await likeWithNotes();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), 'edited note');
    fireEvent.changeText(screen.getByLabelText('Private note, only you see this'), '');
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('like-sheet')).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    expect(screen.getByLabelText('Note to Person 1').props.value).toBe('edited note');
    expect(screen.getByLabelText('Private note, only you see this').props.value).toBe('');
    expect(mockLike).toHaveBeenCalledTimes(1);
  });

  it('drops the draft when the sheet is closed with both notes emptied', async () => {
    await likeWithNotes();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    fireEvent.changeText(screen.getByLabelText('Note to Person 1'), '');
    fireEvent.changeText(screen.getByLabelText('Private note, only you see this'), '');
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('like-sheet')).toBeNull();

    // Reopening shows no prefill: the emptied draft is gone, not reverted to the original notes.
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    expect(screen.getByLabelText('Note to Person 1').props.value).toBe('');
    expect(screen.getByLabelText('Private note, only you see this').props.value).toBe('');
    expect(mockLike).toHaveBeenCalledTimes(1);
  });

  it('opens empty on a different card', async () => {
    await likeWithNotes();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Not for me' }));
    });
    expect(mockPass).toHaveBeenCalled();
    await screen.findByLabelText('Person 2 photo 1');
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 2' }));
    expect(screen.getByLabelText('Note to Person 2').props.value).toBe('');
  });

  it('opens empty for a different target on the same card', async () => {
    await likeWithNotes();
    fireEvent.press(await screen.findByRole('button', { name: 'Reply to: Question a' }));
    expect(screen.getByLabelText('Note to Person 1').props.value).toBe('');
    expect(screen.getByLabelText('Private note, only you see this').props.value).toBe('');
  });
});

describe('the banner stack', () => {
  it('holds the match banner, the gone notice and the paused notice as siblings, none with its own top', async () => {
    mockLike
      .mockRejectedValueOnce(pausedError())
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockResolvedValueOnce({ success: true, isMatch: true, matchId: 'm' });
    await renderToasted();

    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await send();
    await screen.findByText('Your profile is paused — resume to like');

    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    await send();
    await screen.findByLabelText('Person 2 photo 1');
    expect(await screen.findByText('This profile is no longer available.')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Like Person 2' }));
    await send();
    expect(await screen.findByText("It's a match with Person 2!")).toBeTruthy();

    const stack = screen.getByTestId('banner-stack');
    const idOf = (node: ReactTestInstance | string): string =>
      typeof node === 'string' ? '' : (node.props.testID ?? idOf(node.children[0]));
    const order = stack.children.map(idOf);
    expect(order).toEqual(['match-banner', 'gone-notice', 'paused-notice']);
    expect(StyleSheet.flatten(stack.props.style)).toMatchObject({ position: 'absolute' });
    expect(StyleSheet.flatten(stack.props.style).top).toBeDefined();

    for (const id of ['match-banner', 'gone-notice', 'paused-notice']) {
      const banner = within(stack).getByTestId(id);
      const style = StyleSheet.flatten(banner.props.style) ?? {};
      expect(style.position).toBeUndefined();
      expect(style.top).toBeUndefined();
    }
    // The paused notice stays pressable; the others let touches through.
    expect(stack.props.pointerEvents).toBe('box-none');
    expect(within(stack).getByTestId('match-banner').props.pointerEvents).toBe('none');
    expect(within(stack).getByTestId('gone-notice').props.pointerEvents).toBe('none');
  });

  it('draws no stack while no banner is visible', async () => {
    await renderToasted();
    expect(screen.queryByTestId('banner-stack')).toBeNull();
  });
});

describe('sameLikeTarget', () => {
  it('compares kind and id', () => {
    expect(sameLikeTarget({ kind: 'profile' }, { kind: 'profile' })).toBe(true);
    expect(sameLikeTarget({ kind: 'profile' }, { kind: 'voice', id: 'v', question: 'q' })).toBe(false);
    const photo = { kind: 'photo', id: 'a', url: 'u', label: 'l' } as const;
    expect(sameLikeTarget(photo, { ...photo })).toBe(true);
    expect(sameLikeTarget(photo, { ...photo, id: 'b' })).toBe(false);
  });
});

describe('the like sheet and story in Dutch', () => {
  it('speaks Dutch in the action bar, the sheet and the photo labels', async () => {
    setLocaleForTests('nl');
    await renderToasted();
    expect(screen.getByRole('button', { name: 'Niet voor mij' })).toBeTruthy();
    expect(screen.getByLabelText('Person 1 foto 1')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Like Person 1' }));
    expect(screen.getByLabelText('Berichtje voor Person 1')).toBeTruthy();
    expect(screen.getByLabelText('Privénotitie, alleen jij ziet dit')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Versturen' })).toBeTruthy();
    expect(screen.getByText('Voeg een berichtje toe (optioneel)')).toBeTruthy();
  });
});
