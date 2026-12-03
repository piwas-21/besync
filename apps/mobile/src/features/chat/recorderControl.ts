/**
 * Native side effects of the voice recorder that must never throw: leaving recording mode, stopping
 * the recorder for its file, and stopping a leftover recording when the composer goes away.
 */

import { setAudioModeAsync, type useAudioRecorder } from 'expo-audio';

type Recorder = ReturnType<typeof useAudioRecorder>;

/** Back to the normal playback mode; a failure here must never lose a recording or throw. */
export async function releaseRecordingMode(): Promise<void> {
  try {
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  } catch {
    // The next recording or playback sets the mode again.
  }
}

/** Stops the recorder and returns the file, or null when there is none. */
export async function stopRecorder(recorder: Recorder): Promise<string | null> {
  let uri: string | null = null;
  try {
    await recorder.stop();
    uri = recorder.uri ?? null;
  } catch {
    uri = null;
  }
  // Separate from the stop: a mode failure must not discard a good recording.
  await releaseRecordingMode();
  return uri;
}

/**
 * The microphone must not stay live: stop whenever the recorder really is recording (or paused for
 * undo). expo-audio may already have released the recorder: any native throw is swallowed here.
 */
export function stopLeftoverRecording(recorder: Recorder, recordingPhase: boolean, paused: boolean): void {
  try {
    if (recordingPhase || recorder.isRecording || paused) {
      void Promise.resolve(recorder.stop())
        .catch(() => undefined)
        .then(releaseRecordingMode);
    }
  } catch {
    // Nothing left to stop.
  }
}
