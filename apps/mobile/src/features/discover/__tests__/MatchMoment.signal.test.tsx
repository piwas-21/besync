import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});

import { MatchMoment } from '../MatchMoment';
import { ThemeProvider } from '../../../design';
import { setLocaleForTests } from '../../../i18n';
import type { MatchInfo } from '../useDiscoverDeck';

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderMoment = (match: MatchInfo) =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <MatchMoment match={match} meId="me" myPhotoUrl={null} onSayHi={jest.fn()} onKeepLooking={jest.fn()} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

const base = { userId: 'u1', name: 'Robin', photoUrl: null, matchId: 'm1' };

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('MatchMoment story', () => {
  it('labels a signal context as a Sync Signal', () => {
    renderMoment({
      ...base,
      openingContext: {
        fromUserId: 'u1',
        note: 'Loved this',
        target: { type: 'photo', id: 'p' },
        item: { type: 'photo', url: 'https://i/p.jpg' },
        source: 'signal',
      },
    });
    expect(screen.getByText('Robin reacted to this')).toBeTruthy();
    expect(screen.getByText("Robin's Sync Signal")).toBeTruthy();
    expect(screen.getByText('“Loved this”')).toBeTruthy();
    expect(screen.queryByText('Robin liked this')).toBeNull();
    expect(screen.queryByText("Robin's note")).toBeNull();
    // a photo is a small thumbnail beside the label, not a second large copy
    expect(screen.getByTestId('match-story-photo')).toBeTruthy();
  });

  it('labels it in Dutch', () => {
    setLocaleForTests('nl');
    renderMoment({ ...base, openingContext: { fromUserId: 'u1', note: 'Mooi', target: null, source: 'signal' } });
    expect(screen.getByText('Sync Signal van Robin')).toBeTruthy();
  });

  it('keeps the like labels for a like context', () => {
    renderMoment({
      ...base,
      openingContext: {
        fromUserId: 'u1',
        note: 'Nice',
        target: { type: 'prompt', id: 'p' },
        item: { type: 'prompt', question: 'Q', answer: 'A' },
      },
    });
    expect(screen.getByText('Robin liked this')).toBeTruthy();
    expect(screen.getByText("Robin's note")).toBeTruthy();
  });

  it('says "Your Sync Signal" when I sent it', () => {
    renderMoment({ ...base, openingContext: { fromUserId: 'me', note: 'Hi', target: null, source: 'signal' } });
    expect(screen.getByText('Your Sync Signal')).toBeTruthy();
  });

  it('says "You liked this" and "Your note" for my own like', () => {
    renderMoment({
      ...base,
      openingContext: {
        fromUserId: 'me',
        note: 'Nice',
        target: { type: 'prompt', id: 'p' },
        item: { type: 'prompt', question: 'Q', answer: 'A' },
      },
    });
    expect(screen.getByText('You liked this')).toBeTruthy();
    expect(screen.getByText('Your note')).toBeTruthy();
  });

  it('shows a note without an item flush at the top of the card', () => {
    renderMoment({ ...base, openingContext: { fromUserId: 'u1', note: 'Just this', target: null } });
    expect(screen.getByText('“Just this”')).toBeTruthy();
    expect(screen.queryByText('Robin liked this')).toBeNull();
    let noteBlock = screen.getByText("Robin's note").parent;
    while (noteBlock && String(noteBlock.type) !== 'View') noteBlock = noteBlock.parent;
    expect(noteBlock?.props.style).toEqual({ marginTop: 0 });
  });

  it('shows the liked item without a note block when no comment came with it', () => {
    renderMoment({
      ...base,
      openingContext: { fromUserId: 'u1', note: '', target: { type: 'photo', id: 'p' }, item: { type: 'photo', url: 'https://i/p.jpg' } },
    });
    expect(screen.getByTestId('match-story-photo')).toBeTruthy();
    expect(screen.getByText('Robin liked this')).toBeTruthy();
    expect(screen.queryByText("Robin's note")).toBeNull();
  });

  it('has no story card without an item or a note, and nothing at all without a match', () => {
    renderMoment({ ...base, openingContext: { fromUserId: 'u1', note: '', target: null } });
    expect(screen.getByTestId('match-moment')).toBeTruthy();
    expect(screen.queryByTestId('match-story')).toBeNull();
    screen.unmount();
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider scheme="light">
          <MatchMoment match={null} meId="me" myPhotoUrl={null} onSayHi={jest.fn()} onKeepLooking={jest.fn()} />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.queryByTestId('match-moment')).toBeNull();
  });
});
