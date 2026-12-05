import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * The one place that talks to expo-haptics (spec section 1, haptics map):
 *   selection  chip, segment and tab changes
 *   toggle     switch on and off
 *   lightImpact  like and send
 *   success    match
 *   error      destructive confirm
 *   tick       slider step
 * Android plays its native effects through `performAndroidHapticsAsync` (no VIBRATE permission);
 * when the effect is missing on a device the selection tick stands in. Never call these on scroll.
 */

/** True when the call played; a missing native module (sync throw) or a rejection gives false. */
async function attempt(run: () => Promise<void>): Promise<boolean> {
  try {
    await run();
    return true;
  } catch {
    return false; // no haptics available
  }
}

/**
 * Haptics are a nicety: a failed call never breaks a press. When the first call fails (a sync
 * throw or a rejection) the fallback, if any, is tried once; it can fail quietly too.
 */
function play(run: () => Promise<void>, fallback?: () => Promise<void>): void {
  void attempt(run).then((played) => (played || !fallback ? undefined : attempt(fallback)));
}

type AndroidEffect = 'Toggle_On' | 'Toggle_Off' | 'Confirm' | 'Reject' | 'Segment_Tick';

/** First Android API level that performs each effect (the platform constants are newer than the rest). */
const MIN_API: Record<AndroidEffect, number> = {
  Toggle_On: 34,
  Toggle_Off: 34,
  Segment_Tick: 34,
  Confirm: 30,
  Reject: 30,
};

/** The Android effect, or null when this device, expo-haptics build or platform has none. */
function androidEffect(name: AndroidEffect): Haptics.AndroidHaptics | null {
  if (Platform.OS !== 'android') return null;
  if (Number(Platform.Version) < MIN_API[name]) return null;
  if (typeof Haptics.performAndroidHapticsAsync !== 'function') return null;
  return Haptics.AndroidHaptics?.[name] ?? null;
}

const selectionTick = () => Haptics.selectionAsync();

/** Plays the Android effect when there is one, else the iOS-style call. */
function effect(name: AndroidEffect, ios: () => Promise<void>): void {
  const android = androidEffect(name);
  if (android) play(() => Haptics.performAndroidHapticsAsync(android), selectionTick);
  else play(ios);
}

export const haptics = {
  /** A choice changed (chip, segment, tab). */
  selection: () => play(selectionTick),
  /** A switch went on or off. */
  toggle: (on: boolean) =>
    effect(on ? 'Toggle_On' : 'Toggle_Off', () =>
      Haptics.impactAsync(on ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Soft),
    ),
  /** A like or a send. */
  lightImpact: () => play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A match. */
  success: () => effect('Confirm', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** A destructive confirm. */
  error: () => effect('Reject', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /** One step of a slider. */
  tick: () => effect('Segment_Tick', selectionTick),
} as const;
