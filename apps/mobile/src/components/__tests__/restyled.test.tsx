import React from 'react';
import { Animated, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockGetRemaining = jest.fn();
const mockSend = jest.fn();
const mockCreateAsync = jest.fn();

jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock('expo-av', () => ({ Audio: { Sound: { createAsync: (...a: unknown[]) => mockCreateAsync(...a) } } }));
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

describe('VoicePromptBubble', () => {
  it('shows the question and a mm:ss duration, and starts playback from the labelled button', async () => {
    // The waveform loops forever; its frame updates are not what this test is about.
    jest.spyOn(Animated, 'loop').mockReturnValue({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
    const setOnPlaybackStatusUpdate = jest.fn();
    mockCreateAsync.mockResolvedValue({
      sound: { setOnPlaybackStatusUpdate, pauseAsync: jest.fn(), unloadAsync: jest.fn().mockResolvedValue(undefined) },
    });
    render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={75} promptText="A story" />);
    expect(screen.getByText('A story')).toBeTruthy();
    expect(screen.getByText('1:15')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice prompt' }));
    });
    expect(mockCreateAsync).toHaveBeenCalledWith({ uri: 'https://v/1.m4a' }, { shouldPlay: true });
    expect(screen.getByRole('button', { name: 'Pause voice prompt' })).toBeTruthy();
  });
});

describe('VoicePromptBubble lifecycle and motion', () => {
  const fakeSound = () => ({
    setOnPlaybackStatusUpdate: jest.fn(),
    pauseAsync: jest.fn(),
    unloadAsync: jest.fn().mockResolvedValue(undefined),
  });
  const press = async () => {
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Play voice prompt' }));
    });
  };

  it('does not loop the waveform under Reduce Motion', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    mockCreateAsync.mockResolvedValue({ sound: fakeSound() });
    render(
      <ThemeContext.Provider value={createTheme('light', true)}>
        <VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />
      </ThemeContext.Provider>,
    );
    await press();
    expect(screen.getByRole('button', { name: 'Pause voice prompt' })).toBeTruthy();
    expect(loop).not.toHaveBeenCalled();
  });

  it('stops the waveform and unloads the sound on unmount', async () => {
    jest.spyOn(Animated, 'loop').mockReturnValue({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
    const stop = jest.spyOn(Animated.Value.prototype, 'stopAnimation');
    const sound = fakeSound();
    mockCreateAsync.mockResolvedValue({ sound });
    const view = render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />);
    await press();
    stop.mockClear();
    view.unmount();
    expect(stop).toHaveBeenCalled();
    expect(sound.unloadAsync).toHaveBeenCalled();
  });

  it('unloads a sound that finishes loading after the card is gone', async () => {
    const sound = fakeSound();
    let resolveLoad: (value: { sound: typeof sound }) => void = () => undefined;
    mockCreateAsync.mockReturnValue(new Promise((resolve) => (resolveLoad = resolve)));
    const view = render(<VoicePromptBubble voiceUrl="https://v/1.m4a" duration={5} />);
    fireEvent.press(screen.getByRole('button', { name: 'Play voice prompt' }));
    view.unmount();
    await act(async () => {
      resolveLoad({ sound });
    });
    expect(sound.unloadAsync).toHaveBeenCalled();
    expect(sound.setOnPlaybackStatusUpdate).not.toHaveBeenCalled();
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
