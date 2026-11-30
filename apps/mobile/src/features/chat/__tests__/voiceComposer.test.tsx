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
const upload = uploadVoiceNote as jest.Mock;

const setup = (extra: Partial<React.ComponentProps<typeof ThreadComposer>> = {}) => {
  const onSendVoice = jest.fn(async () => true);
  render(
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
  return { onSendVoice };
};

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

  it('cancel stops the recording and sends nothing', async () => {
    const { onSendVoice } = setup();
    await press('Record a voice message');
    await press('Cancel recording');
    expect(recorder.stop).toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(onSendVoice).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Record a voice message' })).toBeTruthy();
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

  it('the mic is disabled while offline', () => {
    setup({ online: false });
    expect(screen.getByRole('button', { name: 'Record a voice message' }).props.accessibilityState.disabled).toBe(true);
  });
});
