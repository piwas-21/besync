/** What a Sync Signal can point at (shared by the request and the response DTOs). */

/** What a signal can point at (T-214): the liked photo or prompt. */
export const SIGNAL_TARGET_TYPES = ['photo', 'prompt'] as const;
export type SignalTargetType = (typeof SIGNAL_TARGET_TYPES)[number];
