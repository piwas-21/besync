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
import { releaseRecordingMode, stopLeftoverRecording, stopRecorder } from './recorderControl';
import { useDiscardUndo } from './useDiscardUndo';

const TICK_MS = 200;
export { UNDO_WINDOW_MS } from './useDiscardUndo';

export interface VoiceSend {
  voiceKey: string;
  durationSec: number;
}

interface Options {
  conversationId: string;
  /** Sends the chat message; resolves true when it went out (the thread shows its own error otherwise). */
  onSend: (voice: VoiceSend) => Promise<boolean>;
}

export function useVoiceRecorder({ conversationId, onSend }: Options) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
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
    return stopRecorder(recorder);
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

  const { undoable, undoTimer, settling, settleDiscard, cancel, undo } = useDiscardUndo({
    recorder,
    phaseRef,
    startedAt,
    mounted,
    go,
    fail,
    clearTimer,
    halt,
    startTicker,
  });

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
  }, [beginRecording, fail, go, settleDiscard, settling, undoTimer]);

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
      stopLeftoverRecording(recorder, phaseRef.current === 'recording', paused);
    };
  }, [recorder, clearTimer, undoTimer]);

  return { phase, elapsedMs, notice, undoable, start, stop: finish, cancel, undo, allow, dismiss, openSettings };
}
