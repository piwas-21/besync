import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThreadComposer } from '../ThreadComposer';
import { uploadVoiceNote } from '../uploadVoice';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
}));
jest.mock('../uploadVoice', () => ({ uploadVoiceNote: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { recorder, audioModule } = require('expo-audio').__mock;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { setAudioModeAsync } = require('expo-audio') as { setAudioModeAsync: jest.Mock };
const upload = uploadVoiceNote as jest.Mock;

const setup = (extra: Partial<React.ComponentProps<typeof ThreadComposer>> = {}) => {
  const onSendVoice = jest.fn(async () => true);
  const view = render(
    <ThreadComposer
      conversationId="c1"
      online
      error={null}
      starters={[]}
      onTyping={jest.fn()}
      onSend={jest.fn(async () => true)}
      onSendVoice={onSendVoice}
      {...extra}
    />
  );
  return { onSendVoice, view };
};
const mic = () => screen.getByRole('button', { name: 'Record a voice message' });

const press = async (name: string) => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
};

let now = 1_000_000;
beforeEach(() => {
  jest.clearAllMocks();
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  audioModule.getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  audioModule.requestRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  upload.mockResolvedValue({ voiceKey: 'voice/u/chat/k.m4a', durationSec: 3 });
});
afterEach(() => jest.restoreAllMocks());

describe('voice composer', () => {
  it('shows the mic while the text is empty and the send button once there is text', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Record a voice message' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send message' })).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Message'), 'Hi');
    expect(screen.queryByRole('button', { name: 'Record a voice message' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeTruthy();
  });

  it('records, uploads and sends with the whole-second length', async () => {
    const { onSendVoice } = setup();
    await press('Record a voice message');
    expect(recorder.prepareToRecordAsync).toHaveBeenCalled();
    expect(recorder.record).toHaveBeenCalled();
    now += 3200;
    await press('Stop and send');
    expect(upload).toHaveBeenCalledWith('c1', 'file:///cache/voice.m4a', 3);
    expect(onSendVoice).toHaveBeenCalledWith({ voiceKey: 'voice/u/chat/k.m4a', durationSec: 3 });
    expect(screen.getByRole('button', { name: 'Record a voice message' })).toBeTruthy();
  });

  it('discards a recording under 1 second without uploading', async () => {
    const { onSendVoice } = setup();
    await press('Record a voice message');
    now += 400;
    await press('Stop and send');
    expect(upload).not.toHaveBeenCalled();
    expect(onSendVoice).not.toHaveBeenCalled();
    expect(screen.getByText(/at least 1 second/)).toBeTruthy();
  });

  it('cancel pauses the recording, offers Undo, and after 5 seconds stops it and sends nothing', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    try {
      const { onSendVoice } = setup();
      await press('Record a voice message');
      await press('Cancel recording');
      expect(recorder.pause).toHaveBeenCalled();
      expect(recorder.stop).not.toHaveBeenCalled();
      expect(screen.getByText('Recording discarded')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Undo discarding the recording' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Record a voice message' })).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(recorder.stop).toHaveBeenCalled();
      expect(screen.queryByText('Recording discarded')).toBeNull();
      expect(upload).not.toHaveBeenCalled();
      expect(onSendVoice).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('Undo within 5 seconds resumes the same recording and it still sends', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    try {
      const { onSendVoice } = setup();
      await press('Record a voice message');
      now += 2000;
      await press('Cancel recording');
      now += 3000; // the undo window: paused time must not count as recorded time
      await act(async () => {
        jest.advanceTimersByTime(3000);
      });
      expect(recorder.stop).not.toHaveBeenCalled();
      recorder.record.mockClear();
      await press('Undo discarding the recording');
      expect(recorder.record).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Recording discarded')).toBeNull();
      expect(screen.getByRole('button', { name: 'Stop and send' })).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(6000); // the old timeout must be gone
      });
      expect(recorder.stop).not.toHaveBeenCalled();
      now += 1000;
      await press('Stop and send');
      expect(upload).toHaveBeenCalledWith('c1', 'file:///cache/voice.m4a', 3);
      expect(onSendVoice).toHaveBeenCalledWith({ voiceKey: 'voice/u/chat/k.m4a', durationSec: 3 });
    } finally {
      jest.useRealTimers();
    }
  });

  it('a new recording waits for the expiry stop that is still in flight', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    try {
      setup();
      await press('Record a voice message');
      await press('Cancel recording');
      let finishStop: () => void = () => undefined;
      recorder.stop.mockImplementationOnce(() => new Promise<void>((resolve) => (finishStop = resolve)));
      await act(async () => {
        jest.advanceTimersByTime(5000); // the expiry starts stopping the old recording
      });
      recorder.prepareToRecordAsync.mockClear();
      recorder.record.mockClear();
      await press('Record a voice message');
      expect(recorder.prepareToRecordAsync).not.toHaveBeenCalled();
      await act(async () => {
        finishStop();
      });
      expect(recorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
      expect(recorder.record).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('starting a new recording while an undo is pending settles the old one first', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    try {
      setup();
      await press('Record a voice message');
      await press('Cancel recording');
      recorder.stop.mockClear();
      await press('Record a voice message');
      expect(recorder.stop).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Recording discarded')).toBeNull();
      expect(screen.getByRole('button', { name: 'Stop and send' })).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('explains the microphone first, then records after "Allow microphone"', async () => {
    audioModule.getRecordingPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    setup();
    await press('Record a voice message');
    expect(screen.getByText('Send a voice message')).toBeTruthy();
    expect(recorder.record).not.toHaveBeenCalled();
    await press('Allow microphone');
    expect(audioModule.requestRecordingPermissionsAsync).toHaveBeenCalled();
    expect(recorder.record).toHaveBeenCalled();
  });

  it('shows the denied copy with "Open settings" when the microphone is refused', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    audioModule.getRecordingPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    audioModule.requestRecordingPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    setup();
    await press('Record a voice message');
    await press('Allow microphone');
    expect(screen.getByText('Microphone is off')).toBeTruthy();
    expect(recorder.record).not.toHaveBeenCalled();
    await press('Open settings');
    expect(open).toHaveBeenCalled();
    await press('Not now');
    expect(screen.queryByText('Microphone is off')).toBeNull();
  });

  it('goes straight to the denied copy when the system will not ask again', async () => {
    audioModule.getRecordingPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    setup();
    await press('Record a voice message');
    expect(screen.getByText('Microphone is off')).toBeTruthy();
    expect(audioModule.requestRecordingPermissionsAsync).not.toHaveBeenCalled();
  });

  it('shows a neutral line when the upload or the send fails, never the server text', async () => {
    upload.mockRejectedValue(new Error('S3 says SignatureDoesNotMatch'));
    setup();
    await press('Record a voice message');
    now += 2000;
    await press('Stop and send');
    expect(screen.getByText("Couldn't send the voice message. Try again.")).toBeTruthy();
    expect(screen.queryByText(/Signature/)).toBeNull();
  });

  it('shows the record failure when the recorder cannot start', async () => {
    recorder.prepareToRecordAsync.mockRejectedValueOnce(new Error('busy'));
    setup();
    await press('Record a voice message');
    expect(screen.getByText("Couldn't record. Try again.")).toBeTruthy();
  });

  it('ignores a second tap while the first start is still waiting (one recorder, one timer)', async () => {
    setup();
    const button = mic();
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    expect(recorder.prepareToRecordAsync).toHaveBeenCalledTimes(1);
    expect(recorder.record).toHaveBeenCalledTimes(1);
  });

  it('disables the mic while the recorder is starting', async () => {
    let release: (p: { granted: boolean; canAskAgain: boolean }) => void = () => undefined;
    audioModule.getRecordingPermissionsAsync.mockReturnValue(new Promise((r) => (release = r)));
    setup();
    await act(async () => {
      fireEvent.press(mic());
    });
    expect(mic().props.accessibilityState.disabled).toBe(true);
    await act(async () => release({ granted: true, canAskAgain: true }));
    expect(screen.getByRole('button', { name: 'Stop and send' })).toBeTruthy();
  });

  it('stops and sends by itself at 60 seconds', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    const { onSendVoice } = setup();
    await press('Record a voice message');
    now += 60_000;
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(upload).toHaveBeenCalledWith('c1', 'file:///cache/voice.m4a', 60);
    expect(onSendVoice).toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('stops the microphone and resets the audio mode when the screen goes away mid-recording', async () => {
    const { view } = setup();
    await press('Record a voice message');
    recorder.stop.mockClear();
    setAudioModeAsync.mockClear();
    view.unmount();
    expect(recorder.stop).toHaveBeenCalled();
    await act(async () => {});
    expect(setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsRecording: false }));
  });

  it('never throws on unmount when the released recorder throws on every read and stop', () => {
    const { view } = setup();
    Object.defineProperty(recorder, 'isRecording', {
      configurable: true,
      get: () => {
        throw new Error('released');
      },
    });
    try {
      expect(() => view.unmount()).not.toThrow();
    } finally {
      Object.defineProperty(recorder, 'isRecording', { configurable: true, writable: true, value: false });
    }
  });

  it('never throws on unmount when stopping a recording throws synchronously', async () => {
    const { view } = setup();
    await press('Record a voice message');
    recorder.stop.mockImplementationOnce(() => {
      throw new Error('released');
    });
    expect(() => view.unmount()).not.toThrow();
  });

  it('does not start the microphone when the screen went away while it was getting ready', async () => {
    let ready: () => void = () => undefined;
    recorder.prepareToRecordAsync.mockReturnValueOnce(new Promise<void>((r) => (ready = r)));
    const { view } = setup();
    await act(async () => {
      fireEvent.press(mic());
    });
    view.unmount();
    await act(async () => ready());
    expect(recorder.record).not.toHaveBeenCalled();
  });

  it('resets the audio mode when the recorder fails to prepare', async () => {
    recorder.prepareToRecordAsync.mockRejectedValueOnce(new Error('busy'));
    setup();
    setAudioModeAsync.mockClear();
    await press('Record a voice message');
    expect(setAudioModeAsync).toHaveBeenLastCalledWith(expect.objectContaining({ allowsRecording: false }));
  });

  it('still sends a good recording when resetting the audio mode fails', async () => {
    const { onSendVoice } = setup();
    await press('Record a voice message');
    setAudioModeAsync.mockRejectedValueOnce(new Error('mode'));
    now += 3000;
    await press('Stop and send');
    expect(onSendVoice).toHaveBeenCalledWith({ voiceKey: 'voice/u/chat/k.m4a', durationSec: 3 });
  });

  it('the mic is disabled while offline', () => {
    setup({ online: false });
    expect(screen.getByRole('button', { name: 'Record a voice message' }).props.accessibilityState.disabled).toBe(true);
  });
});
