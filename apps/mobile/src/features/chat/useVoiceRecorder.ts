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
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch {
      return null;
    }
    return recorder.uri ?? null;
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
      setNotice(t('chat.voice.tooShort'));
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

  const beginRecording = useCallback(async () => {
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      fail('record');
      return;
    }
    startedAt.current = Date.now();
    setElapsedMs(0);
    go('recording');
    timer.current = setInterval(() => {
      const elapsed = Date.now() - startedAt.current;
      setElapsedMs(elapsed);
      if (shouldAutoStop(elapsed)) void finish();
    }, TICK_MS);
  }, [recorder, fail, go, finish]);

  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle') return;
    setNotice(null);
    try {
      const step = permissionStep(await AudioModule.getRecordingPermissionsAsync());
      if (step === 'record') await beginRecording();
      else go(step);
    } catch {
      fail('record');
    }
  }, [beginRecording, fail, go]);

  const allow = useCallback(async () => {
    try {
      const step = permissionAnswerStep(await AudioModule.requestRecordingPermissionsAsync());
      if (step === 'record') await beginRecording();
      else go('denied');
    } catch {
      fail('record');
    }
  }, [beginRecording, fail, go]);

  const cancel = useCallback(async () => {
    if (phaseRef.current === 'recording') await halt();
    go('idle');
  }, [go, halt]);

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
      if (phaseRef.current === 'recording') void recorder.stop().catch(() => undefined);
    };
  }, [recorder, clearTimer]);

  return { phase, elapsedMs, notice, start, stop: finish, cancel, allow, dismiss, openSettings };
}
