/**
 * The take-back of a discarded voice recording, used by `useVoiceRecorder`: cancel only pauses the
 * recorder for UNDO_WINDOW_MS, undo resumes it, and the timeout (or a new recording) stops it for good.
 */

import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import type { useAudioRecorder } from 'expo-audio';
import type { VoicePhase, VoiceStage } from './voiceRecorderState';

/** How long a discarded recording can be taken back. */
export const UNDO_WINDOW_MS = 5000;

interface DiscardUndoDeps {
  recorder: ReturnType<typeof useAudioRecorder>;
  phaseRef: MutableRefObject<VoicePhase>;
  startedAt: MutableRefObject<number>;
  mounted: MutableRefObject<boolean>;
  go: (next: VoicePhase) => void;
  fail: (stage: VoiceStage) => void;
  clearTimer: () => void;
  /** Stops the recorder and returns the file, or null when there is none. */
  halt: () => Promise<string | null>;
  startTicker: () => void;
}

export function useDiscardUndo({
  recorder,
  phaseRef,
  startedAt,
  mounted,
  go,
  fail,
  clearTimer,
  halt,
  startTicker,
}: DiscardUndoDeps) {
  // A discarded recording is only paused for UNDO_WINDOW_MS; undo resumes it, the timeout stops it for good.
  const [undoable, setUndoable] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedAt = useRef(0);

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
  }, [clearUndoTimer, halt, mounted]);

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
  }, [go, halt, recorder, clearTimer, clearUndoTimer, settleDiscard, phaseRef]);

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
  }, [clearUndoTimer, recorder, halt, fail, go, startTicker, phaseRef, startedAt]);

  return { undoable, undoTimer, settling, settleDiscard, cancel, undo };
}
