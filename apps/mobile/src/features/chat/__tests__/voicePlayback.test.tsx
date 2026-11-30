import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { MessageBubble } from '../../../components/chat/MessageBubble';
import { LOAD_TIMEOUT_MS, playbackFraction } from '../../../components/chat/VoiceMessage';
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
  Object.assign(playerStatus, { playing: false, currentTime: 0, duration: 0, didJustFinish: false, isLoaded: true });
  player.play.mockImplementation(() => undefined);
});
afterEach(() => jest.useRealTimers());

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

  it('offers pause and the elapsed time while playing', async () => {
    Object.assign(playerStatus, { playing: true, currentTime: 4.2, duration: 12 });
    render(<MessageBubble message={voice()} isMine />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice message' }));
    });
    expect(screen.getByText('0:04')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Pause voice message' }));
    expect(player.pause).toHaveBeenCalled();
  });

  it('does not touch the player until the first tap', () => {
    render(<MessageBubble message={voice()} isMine={false} />);
    expect(player.play).not.toHaveBeenCalled();
  });

  it('pauses the voice message that was playing when another one starts', async () => {
    render(
      <>
        <MessageBubble message={voice({ id: 'a' })} isMine={false} />
        <MessageBubble message={voice({ id: 'b' })} isMine={false} />
      </>
    );
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', { name: 'Play voice message' })[0]);
    });
    expect(player.pause).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', { name: 'Play voice message' })[1]);
    });
    expect(player.pause).toHaveBeenCalled();
  });

  it('says it cannot play when the url never loads (expired)', async () => {
    jest.useFakeTimers();
    Object.assign(playerStatus, { isLoaded: false });
    render(<MessageBubble message={voice()} isMine={false} />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice message' }));
    });
    expect(screen.queryByText("Couldn't play this voice message.")).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(LOAD_TIMEOUT_MS + 1);
    });
    expect(screen.getByText("Couldn't play this voice message.")).toBeTruthy();
  });

  it('says it cannot play when the player throws', async () => {
    player.play.mockImplementation(() => {
      throw new Error('bad source');
    });
    render(<MessageBubble message={voice()} isMine={false} />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice message' }));
    });
    expect(screen.getByText("Couldn't play this voice message.")).toBeTruthy();
  });

  it('retries from the error row: a fresh player that plays again', async () => {
    player.play.mockImplementationOnce(() => {
      throw new Error('expired');
    });
    render(<MessageBubble message={voice()} isMine={false} />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice message' }));
    });
    expect(player.play).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: "Couldn't play this voice message." }));
    });
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Couldn't play this voice message.")).toBeNull();
  });

  it('does not start playing by itself when a freshly signed url arrives', async () => {
    const other = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => undefined) };
    const audio = jest.requireMock('expo-audio');
    const spy = jest
      .spyOn(audio, 'useAudioPlayer')
      .mockImplementation((src: unknown) => (src === 'https://s3/get' ? player : other));
    const { rerender } = render(<MessageBubble message={voice()} isMine={false} />);
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice message' }));
    });
    expect(player.play).toHaveBeenCalledTimes(1);
    rerender(<MessageBubble message={voice({ voiceUrl: 'https://s3/fresh' })} isMine={false} />);
    await act(async () => {});
    expect(other.play).not.toHaveBeenCalled();
    spy.mockRestore();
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
