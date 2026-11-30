/**
 * Only one voice message plays at a time: a player that starts pauses the one that was playing.
 */

export interface PlayerHandle {
  pause: () => void;
}

let active: PlayerHandle | null = null;

/** Makes `handle` the playing one and pauses the previous one. */
export function claimActivePlayer(handle: PlayerHandle): void {
  if (active && active !== handle) active.pause();
  active = handle;
}

/** The player went away (unmounted); it no longer holds the slot. */
export function releaseActivePlayer(handle: PlayerHandle): void {
  if (active === handle) active = null;
}
