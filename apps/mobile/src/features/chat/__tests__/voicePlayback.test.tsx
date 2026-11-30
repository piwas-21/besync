import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { MessageBubble } from '../../../components/chat/MessageBubble';
import { playbackFraction } from '../../../components/chat/VoiceMessage';
import { ConversationRow } from '../ConversationRow';
import { ME, THEM, conversation, message } from './fixtures';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { player, playerStatus } = require('expo-audio').__mock;

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(playerStatus, { playing: false, currentTime: 0, duration: 0, didJustFinish: false });
});

const voice = (extra = {}) =>
  message({ isVoiceNote: true, content: '', voiceUrl: 'https://s3/get', voiceDurationSec: 12, ...extra });

describe('voice bubble', () => {
  it('shows play and the duration, and plays on tap', async () => {
    render(<MessageBubble message={voice()} isMine={false} />);
    expect(screen.getByText('0:12')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice message' }));
    });
    expect(player.play).toHaveBeenCalled();
  });

  it('offers pause and the elapsed time while playing', () => {
    Object.assign(playerStatus, { playing: true, currentTime: 4.2, duration: 12 });
    render(<MessageBubble message={voice()} isMine />);
    expect(screen.getByText('0:04')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Pause voice message' }));
    expect(player.pause).toHaveBeenCalled();
  });

  it('shows just the "Voice message" label without a url, and does not crash', () => {
    render(<MessageBubble message={voice({ voiceUrl: undefined })} isMine={false} />);
    expect(screen.getByText('Voice message')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play voice message' })).toBeNull();
  });

  it('shows "Read" under my voice message only when isRead is true', () => {
    const { rerender } = render(<MessageBubble message={voice({ senderId: ME, isRead: false })} isMine />);
    expect(screen.queryByText(/Read/)).toBeNull();
    rerender(<MessageBubble message={voice({ senderId: ME, isRead: true })} isMine />);
    expect(screen.getByText(/Read/)).toBeTruthy();
  });
});

describe('playbackFraction', () => {
  it('is safe for zero and overshooting values', () => {
    expect(playbackFraction(1, 0)).toBe(0);
    expect(playbackFraction(6, 12)).toBe(0.5);
    expect(playbackFraction(20, 12)).toBe(1);
    expect(playbackFraction(-1, 12)).toBe(0);
  });
});

describe('list preview of a voice message', () => {
  const row = (last: ReturnType<typeof message>) =>
    render(
      <ConversationRow
        conversation={conversation('a', { lastMessage: last, lastMessageAt: last.createdAt })}
        me={ME}
        section="theirTurn"
        quiet={false}
        onOpen={jest.fn()}
        onCloseKindly={jest.fn()}
      />
    );

  it('reads "Voice message" from them and "You: Voice message" from me', () => {
    row(voice({ senderId: THEM }));
    expect(screen.getByText('Voice message')).toBeTruthy();
    screen.unmount();
    row(voice({ senderId: ME }));
    expect(screen.getByText('You: Voice message')).toBeTruthy();
  });
});
