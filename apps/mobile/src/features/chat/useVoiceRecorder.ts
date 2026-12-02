/**
 * Voice composer state: permission steps, recording (expo-audio, AAC .m4a), timer, auto-stop at
 * 60 s, discard under 1 s, upload and send. The rules live in voiceRecorderState.ts.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { t } from '../../i18n';
import {
  permissionAnswerStep,
  permissionStep,
  shouldAutoStop,
  voiceFailureCopy,
  voiceOutcome,
  type VoicePhase,
  type VoiceStage,
} from './voiceRecorderState';
import { uploadVoiceNote } from './uploadVoice';

const TICK_MS = 200;
/** How long a discarded recording can be taken back. */
export const UNDO_WINDOW_MS = 5000;

export interface VoiceSend {
  voiceKey: string;
  durationSec: number;
}

interface Options {
  conversationId: string;
  /** Sends the chat message; resolves true when it went out (the thread shows its own error otherwise). */
  onSend: (voice: VoiceSend) => Promise<boolean>;
}

/** Back to the normal playback mode; a failure here must never lose a recording or throw. */
async function releaseRecordingMode(): Promise<void> {
  try {
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  } catch {
    // The next recording or playback sets the mode again.
  }
}

export function useVoiceRecorder({ conversationId, onSend }: Options) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  // A discarded recording is only paused for UNDO_WINDOW_MS; undo resumes it, the timeout stops it for good.
  const [undoable, setUndoable] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedAt = useRef(0);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const phaseRef = useRef<VoicePhase>('idle');
  const mounted = useRef(true);
  // The timer calls finish later; it must see the latest onSend.
  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;

  const go = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    if (mounted.current) setPhase(next);
  }, []);

  const clearTimer = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);

  /** Stops the recorder and returns the file, or null when there is none. */
  const halt = useCallback(async (): Promise<string | null> => {
    clearTimer();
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
  }, [recorder, clearTimer]);

  const fail = useCallback(
    (stage: VoiceStage) => {
      if (mounted.current) setNotice(voiceFailureCopy(stage));
      go('idle');
    },
    [go]
  );

  const finish = useCallback(async () => {
    if (phaseRef.current !== 'recording') return;
    const elapsed = Date.now() - startedAt.current;
    go('sending');
    const uri = await halt();
    const outcome = voiceOutcome(elapsed);
    if (outcome.kind === 'tooShort') {
      if (mounted.current) setNotice(t('chat.voice.tooShort'));
      go('idle');
      return;
    }
    if (!uri) return fail('record');
    let uploaded;
    try {
      uploaded = await uploadVoiceNote(conversationId, uri, outcome.durationSec);
    } catch {
      return fail('upload');
    }
    const ok = await onSendRef.current(uploaded).catch(() => false);
    if (!ok && mounted.current) setNotice(voiceFailureCopy('send'));
    go('idle');
  }, [conversationId, fail, go, halt]);

  const startTicker = useCallback(() => {
    clearTimer();
    timer.current = setInterval(() => {
      const elapsed = Date.now() - startedAt.current;
      setElapsedMs(elapsed);
      if (shouldAutoStop(elapsed)) void finish();
    }, TICK_MS);
  }, [clearTimer, finish]);

  /** Runs in phase 'starting'; ends in 'recording' or back in 'idle'. */
  const beginRecording = useCallback(async () => {
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!mounted.current) {
        // Left the screen while the recorder was getting ready: do not start the microphone.
        await releaseRecordingMode();
        return;
      }
      recorder.record();
    } catch {
      await releaseRecordingMode();
      fail('record');
      return;
    }
    startedAt.current = Date.now();
    setElapsedMs(0);
    go('recording');
    startTicker();
  }, [recorder, fail, go, startTicker]);

  const clearUndoTimer = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
  }, []);

  /** The undo window is over (or a new recording starts): stop the paused recording for good. */
  const settling = useRef<Promise<unknown> | null>(null);
  const settleDiscard = useCallback(async () => {
    clearUndoTimer();
    if (mounted.current) setUndoable(false);
    const run = halt().finally(() => {
      if (settling.current === run) settling.current = null;
    });
    settling.current = run;
    await run;
  }, [clearUndoTimer, halt]);

  const start = useCallback(async () => {
    if (undoTimer.current) await settleDiscard();
    // An expiry stop may still be in flight: it must finish before a new recording starts.
    if (settling.current) await settling.current;
    if (phaseRef.current !== 'idle') return;
    // Claimed before the first await, so a second tap is ignored.
    go('starting');
    setNotice(null);
    try {
      const step = permissionStep(await AudioModule.getRecordingPermissionsAsync());
      if (step === 'record') await beginRecording();
      else go(step);
    } catch {
      fail('record');
    }
  }, [beginRecording, fail, go, settleDiscard]);

  const allow = useCallback(async () => {
    if (phaseRef.current !== 'prePermission') return;
    go('starting');
    try {
      const step = permissionAnswerStep(await AudioModule.requestRecordingPermissionsAsync());
      if (step === 'record') await beginRecording();
      else go('denied');
    } catch {
      fail('record');
    }
  }, [beginRecording, fail, go]);

  /** Discards the recording, but keeps it paused for UNDO_WINDOW_MS so `undo` can bring it back. */
  const cancel = useCallback(async () => {
    if (phaseRef.current !== 'recording') {
      go('idle');
      return;
    }
    clearTimer();
    try {
      recorder.pause();
    } catch {
      // Cannot pause: discard at once, no undo.
      await halt();
      go('idle');
      return;
    }
    pausedAt.current = Date.now();
    go('idle');
    setUndoable(true);
    clearUndoTimer();
    undoTimer.current = setTimeout(() => void settleDiscard(), UNDO_WINDOW_MS);
  }, [go, halt, recorder, clearTimer, clearUndoTimer, settleDiscard]);

  /** Takes the discard back: the recording resumes where it was paused. */
  const undo = useCallback(() => {
    if (!undoTimer.current || phaseRef.current !== 'idle') return;
    clearUndoTimer();
    setUndoable(false);
    try {
      recorder.record();
    } catch {
      void halt();
      fail('record');
      return;
    }
    startedAt.current += Date.now() - pausedAt.current;
    go('recording');
    startTicker();
  }, [clearUndoTimer, recorder, halt, fail, go, startTicker]);

  const dismiss = useCallback(() => {
    if (phaseRef.current === 'prePermission' || phaseRef.current === 'denied') go('idle');
    setNotice(null);
  }, [go]);

  const openSettings = useCallback(() => {
    void Linking.openSettings();
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimer();
      const paused = undoTimer.current !== null;
      if (undoTimer.current) clearTimeout(undoTimer.current);
      undoTimer.current = null;
      // The microphone must not stay live: stop whenever the recorder really is recording.
      // expo-audio may already have released the recorder: any native throw is swallowed here.
      try {
        if (phaseRef.current === 'recording' || recorder.isRecording || paused) {
          void Promise.resolve(recorder.stop())
            .catch(() => undefined)
            .then(releaseRecordingMode);
        }
      } catch {
        // Nothing left to stop.
      }
    };
  }, [recorder, clearTimer]);

  return { phase, elapsedMs, notice, undoable, start, stop: finish, cancel, undo, allow, dismiss, openSettings };
}
