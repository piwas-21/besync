/**
 * Pure rules of the voice composer: how long a recording may be, what to do with a finished one,
 * what to do before the first recording (microphone permission) and how a failure reads.
 */

import { t } from '../../i18n';

/** Server limits (T-121 D3): 1..60 seconds. */
export const VOICE_MIN_SEC = 1;
export const VOICE_MAX_SEC = 60;

export type VoicePhase = 'idle' | 'starting' | 'prePermission' | 'denied' | 'recording' | 'sending';

/** Where a voice message failed; each stage has its own line. */
export type VoiceStage = 'record' | 'upload' | 'send';

export type VoiceOutcome =
  | { kind: 'tooShort' }
  | { kind: 'send'; durationSec: number };

/** The recording reached the limit: stop and send it. */
export const shouldAutoStop = (elapsedMs: number): boolean => elapsedMs >= VOICE_MAX_SEC * 1000;

/** What a finished recording becomes: under 1 s is discarded, else a whole-second length 1..60. */
export function voiceOutcome(elapsedMs: number): VoiceOutcome {
  if (!Number.isFinite(elapsedMs) || elapsedMs < VOICE_MIN_SEC * 1000) return { kind: 'tooShort' };
  const rounded = Math.round(elapsedMs / 1000);
  return { kind: 'send', durationSec: Math.min(VOICE_MAX_SEC, Math.max(VOICE_MIN_SEC, rounded)) };
}

/** "0:07" for the recording timer and the player (whole seconds, never past the limit shown). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export interface MicPermission {
  granted: boolean;
  canAskAgain: boolean;
}

/** First tap on the mic: record now, explain first (the system prompt can still be shown), or point to settings. */
export function permissionStep(p: MicPermission): 'record' | 'prePermission' | 'denied' {
  if (p.granted) return 'record';
  return p.canAskAgain ? 'prePermission' : 'denied';
}

/** After the system prompt: record, or the denied copy. */
export function permissionAnswerStep(p: MicPermission): 'record' | 'denied' {
  return p.granted ? 'record' : 'denied';
}

/** Neutral line for a failure at `stage`; unknown server errors never surface their own text. */
export function voiceFailureCopy(stage: VoiceStage): string {
  return stage === 'record' ? t('chat.voice.recordFailed') : t('chat.voice.sendFailed');
}
