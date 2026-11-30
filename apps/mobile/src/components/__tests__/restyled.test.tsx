import React from 'react';
import { Animated, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockGetRemaining = jest.fn();
const mockSend = jest.fn();

jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('../../api/syncSignal', () => ({
  syncSignalApi: {
    getRemaining: (...a: unknown[]) => mockGetRemaining(...a),
    send: (...a: unknown[]) => mockSend(...a),
  },
}));

import { createTheme } from '../../design/theme';
import { setLocaleForTests } from '../../i18n';
import { ThemeContext } from '../../design/ThemeContext';
import { IntentionBadge } from '../IntentionBadge';
import { PromptCard } from '../PromptCard';
import { SyncSignalModal } from '../SyncSignalModal';
import { VoicePromptBubble } from '../VoicePromptBubble';
import { claimActivePlayer, releaseActivePlayer } from '../chat/activeVoicePlayer';
import { LOAD_TIMEOUT_MS } from '../chat/VoiceMessage';
import type { ProfilePrompt } from '../../api/prompts';

const promptAnswer = {
  id: 'p1',
  profileId: 'x',
  promptId: 'q1',
  answer: 'Sunday markets',
  order: 0,
  prompt: { id: 'q1', text: 'My perfect Sunday', category: 'LIGHT_FUN' },
  createdAt: '',
  updatedAt: '',
} as unknown as ProfilePrompt;

beforeEach(() => setLocaleForTests('en'));
afterEach(() => {
  setLocaleForTests(null);
  jest.restoreAllMocks();
});

describe('IntentionBadge', () => {
  it('shows the short label at sm and the full label at md, with a descriptive a11y label', () => {
    const { rerender } = render(<IntentionBadge mode="LONG_TERM" />);
    expect(screen.getByText('Long-term')).toBeTruthy();
    rerender(<IntentionBadge mode="LONG_TERM" size="md" />);
    expect(screen.getByText('Long-term relationship')).toBeTruthy();
    expect(screen.getByLabelText('Looking for: Long-term relationship')).toBeTruthy();
  });

  it('reads Dutch in NL (short, full and a11y label)', () => {
    setLocaleForTests('nl');
    const { rerender } = render(<IntentionBadge mode="LONG_TERM" />);
    expect(screen.getByText('Langdurig')).toBeTruthy();
    rerender(<IntentionBadge mode="LONG_TERM" size="md" />);
    expect(screen.getByText('Langdurige relatie')).toBeTruthy();
    expect(screen.getByLabelText('Zoekt: Langdurige relatie')).toBeTruthy();
  });

  it('renders nothing for an unknown mode', () => {
    render(<IntentionBadge mode="NOPE" />);
    expect(screen.toJSON()).toBeNull();
  });
});

describe('PromptCard', () => {
  it('shows question, answer and category by default', () => {
    render(<PromptCard promptAnswer={promptAnswer} />);
    expect(screen.getByText('My perfect Sunday')).toBeTruthy();
    expect(screen.getByText('Sunday markets')).toBeTruthy();
    expect(screen.getByText('light fun')).toBeTruthy();
  });

  it('hides the category and shows a footer when asked', () => {
    render(<PromptCard promptAnswer={promptAnswer} showCategory={false} footer={<Text>footer</Text>} />);
    expect(screen.queryByText('light fun')).toBeNull();
    expect(screen.getByText('footer')).toBeTruthy();
  });

  it('is one labelled button when it has onPress', () => {
    const onPress = jest.fn();
    render(<PromptCard promptAnswer={promptAnswer} onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'My perfect Sunday. Sunday markets' }));
    expect(onPress).toHaveBeenCalled();
  });
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { player, playerStatus, playerSources } = require('expo-audio').__mock;

describe('VoicePromptBubble', () => {
  const press = async (name: string) => {
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name }));
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    playerSources.length = 0;
    Object.assign(playerStatus, { playing: false, currentTime: 0, duration: 0, didJustFinish: false, isLoaded: true, error: null });
    // The waveform loops forever; its frame updates are not what these tests are about.
    jest.spyOn(Animated, 'loop').mockReturnValue({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
  });

  it('shows the question and a mm:ss duration, and creates no player before the first tap', () => {
    render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={75} promptText="A story" />);
    expect(screen.getByText('A story')).toBeTruthy();
    expect(screen.getByText('1:15')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play voice prompt' })).toBeTruthy();
    expect(playerSources).toHaveLength(0);
    expect(player.play).not.toHaveBeenCalled();
  });

  it('plays the url on the first tap and offers pause while the player reports playing', async () => {
    Object.assign(playerStatus, { playing: true, currentTime: 2, duration: 8 });
    render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={75} />);
    await press('Play voice prompt');
    expect(playerSources[0]).toBe('https://v/1.m4a');
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Pause voice prompt' })).toBeTruthy();
  });

  it('pauses on tap while playing and resumes from the same player on the next tap', async () => {
    Object.assign(playerStatus, { playing: true, currentTime: 2, duration: 8 });
    const view = render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={75} />);
    await press('Play voice prompt');
    await press('Pause voice prompt');
    expect(player.pause).toHaveBeenCalledTimes(1);

    playerStatus.playing = false;
    view.rerender(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={75} />);
    await press('Play voice prompt');
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it('rewinds to the start when the clip finishes', async () => {
    const view = render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />);
    await press('Play voice prompt');
    Object.assign(playerStatus, { playing: false, currentTime: 5, duration: 5, didJustFinish: true });
    await act(async () => {
      view.rerender(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />);
    });
    expect(player.seekTo).toHaveBeenCalledWith(0);
    expect(screen.getByRole('button', { name: 'Play voice prompt' })).toBeTruthy();
  });

  it('shows the play button again when the player throws on play', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    player.play.mockImplementationOnce(() => {
      throw new Error('no audio');
    });
    playerStatus.playing = true;
    render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />);
    await press('Play voice prompt');
    expect(screen.getByRole('button', { name: 'Play voice prompt' })).toBeTruthy();
    expect(error).toHaveBeenCalled();
  });

  const url = 'https://v/1.m4a';
  const tree = (voiceUrl = url) => <VoicePromptBubble voiceUrl={voiceUrl} duration={5} />;

  it('replaces a player that failed to load on the next tap instead of reusing it', async () => {
    playerStatus.error = 'load failed';
    render(tree());
    await press('Play voice prompt');
    expect(screen.getByText("Couldn't play this voice message.")).toBeTruthy();
    expect(playerSources).toHaveLength(1);
    expect(player.play).toHaveBeenCalledTimes(1);

    // The retry tap mounts a fresh player (the failed one is released), which plays.
    playerStatus.error = null;
    await press('Play voice prompt');
    expect(player.release).toHaveBeenCalledTimes(1);
    expect(playerSources).toEqual([url, url]);
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Couldn't play this voice message.")).toBeNull();
  });

  it('reports a clip that never loads after the load timeout', async () => {
    jest.useFakeTimers();
    try {
      playerStatus.isLoaded = false;
      render(tree());
      await press('Play voice prompt');
      expect(screen.queryByText("Couldn't play this voice message.")).toBeNull();
      await act(async () => {
        jest.advanceTimersByTime(LOAD_TIMEOUT_MS);
      });
      expect(screen.getByText("Couldn't play this voice message.")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not report a clip that loaded within the timeout', async () => {
    jest.useFakeTimers();
    try {
      render(tree());
      await press('Play voice prompt');
      await act(async () => {
        jest.advanceTimersByTime(LOAD_TIMEOUT_MS * 2);
      });
      expect(screen.queryByText("Couldn't play this voice message.")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not report a clip that rebuffers after it has loaded', async () => {
    jest.useFakeTimers();
    try {
      Object.assign(playerStatus, { playing: true, currentTime: 2, duration: 8 });
      const view = render(tree());
      await press('Play voice prompt');
      expect(screen.getByRole('button', { name: 'Pause voice prompt' })).toBeTruthy();
      // Android drops isLoaded while a playing clip rebuffers.
      playerStatus.isLoaded = false;
      view.rerender(tree());
      await act(async () => {
        jest.advanceTimersByTime(LOAD_TIMEOUT_MS * 2);
      });
      expect(screen.queryByText("Couldn't play this voice message.")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('returns to rest with a clean state when the url changes, and releases the old player', async () => {
    playerStatus.error = 'load failed';
    const view = render(tree());
    await press('Play voice prompt');
    expect(screen.getByText("Couldn't play this voice message.")).toBeTruthy();

    playerStatus.error = null;
    view.rerender(tree('https://v/2.m4a'));
    expect(player.release).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Couldn't play this voice message.")).toBeNull();
    expect(screen.getByRole('button', { name: 'Play voice prompt' })).toBeTruthy();
    // The new clip does not start by itself; the next tap plays it with a player of its own.
    expect(player.play).toHaveBeenCalledTimes(1);
    await press('Play voice prompt');
    expect(playerSources).toEqual([url, 'https://v/2.m4a']);
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it('releases the player when the card goes away', async () => {
    const view = render(tree());
    await press('Play voice prompt');
    expect(player.release).not.toHaveBeenCalled();
    view.unmount();
    expect(player.release).toHaveBeenCalledTimes(1);
  });

  it('pauses the voice that was playing when a prompt starts', async () => {
    const other = { pause: jest.fn() };
    claimActivePlayer(other);
    render(tree());
    await press('Play voice prompt');
    expect(other.pause).toHaveBeenCalledTimes(1);
    releaseActivePlayer(other);
  });

  it('does not loop the waveform under Reduce Motion', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    playerStatus.playing = true;
    render(
      <ThemeContext.Provider value={createTheme('light', true)}>
        <VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />
      </ThemeContext.Provider>,
    );
    await press('Play voice prompt');
    expect(screen.getByRole('button', { name: 'Pause voice prompt' })).toBeTruthy();
    expect(loop).not.toHaveBeenCalled();
  });

  it('stops the waveform when the card goes away while playing', async () => {
    const stop = jest.spyOn(Animated.Value.prototype, 'stopAnimation');
    playerStatus.playing = true;
    const view = render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />);
    await press('Play voice prompt');
    stop.mockClear();
    view.unmount();
    expect(stop).toHaveBeenCalled();
  });
});

describe('SyncSignalModal', () => {
  const handlers = () => ({
    onClose: jest.fn(),
    onSent: jest.fn(),
    onProfileUnavailable: jest.fn(),
    onOpenPremium: jest.fn(),
    onOpenVerification: jest.fn(),
  });
  const open = async (props: Partial<React.ComponentProps<typeof SyncSignalModal>> = {}) => {
    const h = handlers();
    render(<SyncSignalModal visible targetUserId="u1" targetUserName="Mila" {...h} {...props} />);
    await screen.findByText('3 of 5 left today');
    return h;
  };
  const write = (text: string) => fireEvent.changeText(screen.getByLabelText('Sync Signal message'), text);
  const send = async () => {
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Send Sync Signal' }));
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetRemaining.mockResolvedValue({ remaining: 3, dailyLimit: 5, isPremium: false });
  });

  it('keeps Send disabled until the message is long enough, then sends the trimmed text', async () => {
    mockSend.mockResolvedValue({});
    const h = await open();
    expect(screen.getByRole('button', { name: 'Send Sync Signal' }).props.accessibilityState).toMatchObject({
      disabled: true,
    });
    write('  I liked your Sunday answer  ');
    await send();
    expect(mockSend).toHaveBeenCalledWith('u1', 'I liked your Sunday answer');
    expect(h.onSent).toHaveBeenCalled();
  });

  it('shows the Premium link for a free user who used all signals (429)', async () => {
    mockSend.mockRejectedValue({ response: { status: 429 } });
    const h = await open();
    write('I liked your Sunday answer');
    await send();
    expect(await screen.findByText("You've used today's Sync Signals.")).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Learn about Premium' }));
    expect(h.onOpenPremium).toHaveBeenCalled();
  });

  it('lets the caller remove a profile that is gone (404)', async () => {
    mockSend.mockRejectedValue({ response: { status: 404 } });
    const h = await open();
    write('I liked your Sunday answer');
    await send();
    fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));
    expect(h.onProfileUnavailable).toHaveBeenCalled();
  });

  it('hands a 409 YOUR_TURN_LIMIT to the caller instead of the "already sent" text', async () => {
    mockSend.mockRejectedValue({ response: { status: 409, data: { code: 'YOUR_TURN_LIMIT', yourTurnCount: 6, cap: 6 } } });
    const onYourTurnLimit = jest.fn();
    await open({ onYourTurnLimit });
    write('I liked your Sunday answer');
    await send();
    expect(onYourTurnLimit).toHaveBeenCalledWith({ count: 6, cap: 6 });
    expect(screen.queryByText("You've already sent a Sync Signal to this person.")).toBeNull();
  });

  it('keeps the old "already sent" text on a plain 409', async () => {
    mockSend.mockRejectedValue({ response: { status: 409, data: {} } });
    await open({ onYourTurnLimit: jest.fn() });
    write('I liked your Sunday answer');
    await send();
    expect(await screen.findByText("You've already sent a Sync Signal to this person.")).toBeTruthy();
  });
});
