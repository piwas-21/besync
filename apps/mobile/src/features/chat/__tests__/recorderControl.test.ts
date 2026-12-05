const mockSetAudioMode = jest.fn();
jest.mock('expo-audio', () => ({ setAudioModeAsync: (...args: unknown[]) => mockSetAudioMode(...args) }));

import { releaseRecordingMode, stopLeftoverRecording, stopRecorder } from '../recorderControl';

type Recorder = Parameters<typeof stopRecorder>[0];
const recorder = (over: Record<string, unknown> = {}) =>
  ({ stop: jest.fn().mockResolvedValue(undefined), uri: 'file://voice.m4a', isRecording: false, ...over }) as unknown as Recorder;

beforeEach(() => {
  mockSetAudioMode.mockReset().mockResolvedValue(undefined);
});

describe('recorderControl', () => {
  it('leaves recording mode and swallows a failure', async () => {
    mockSetAudioMode.mockRejectedValueOnce(new Error('busy'));
    await expect(releaseRecordingMode()).resolves.toBeUndefined();
    expect(mockSetAudioMode).toHaveBeenCalledWith({ allowsRecording: false, playsInSilentMode: true });
  });

  it('returns the file after a stop, null when the stop fails, and always leaves recording mode', async () => {
    await expect(stopRecorder(recorder())).resolves.toBe('file://voice.m4a');
    await expect(stopRecorder(recorder({ stop: jest.fn().mockRejectedValue(new Error('x')) }))).resolves.toBeNull();
    expect(mockSetAudioMode).toHaveBeenCalledTimes(2);
  });

  it('stops a leftover recording only when one is live or paused, never throwing', () => {
    const idle = recorder();
    stopLeftoverRecording(idle, false, false);
    expect(idle.stop).not.toHaveBeenCalled();
    const paused = recorder();
    stopLeftoverRecording(paused, false, true);
    expect(paused.stop).toHaveBeenCalledTimes(1);
    const released = recorder();
    Object.defineProperty(released, 'isRecording', {
      get() {
        throw new Error('released');
      },
    });
    expect(() => stopLeftoverRecording(released, false, false)).not.toThrow();
  });
});
