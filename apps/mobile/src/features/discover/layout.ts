import { screenGutter } from '../../design';

/** The hero photo takes this share of the screen height (spec section 3: about 68 to 70 percent). */
export const HERO_HEIGHT_RATIO = 0.69;

/** The two outer action buttons (Not for me, Like) and the middle one (Sync Signal): round, 60 / 52 / 60. */
export const ACTION_SIZE = 60;
export const SIGNAL_SIZE = 52;
/** Equal gap between the three buttons. */
export const ACTION_GAP = 20;
/** Distance of the buttons from the bottom edge (the tab bar sits below the screen). */
export const ACTION_BOTTOM = 16;
/** The soft fade above the buttons: content scrolls under it instead of being cut off. */
export const ACTION_FADE = 12;
/** Everything the floating buttons and their fade take from the bottom of the screen. */
export const ACTION_ZONE = ACTION_BOTTOM + ACTION_SIZE + ACTION_FADE;
/** The scroll content ends this far above the bottom: buttons, fade and a gutter. */
export const ACTION_CLEARANCE = ACTION_ZONE + screenGutter;

/**
 * The hero height. It is the usual share of the screen, but never so tall that its bottom (where the
 * name and badges sit) reaches the fade above the buttons: with a measured viewport the name always
 * stays clear of them. Without buttons, or before the viewport is measured, only the share applies.
 */
export function heroHeightFor(windowHeight: number, viewportHeight: number | null, hasActions: boolean): number {
  const share = Math.round(windowHeight * HERO_HEIGHT_RATIO);
  if (!hasActions || viewportHeight === null || viewportHeight <= 0) return share;
  return Math.min(share, Math.round(viewportHeight - ACTION_ZONE));
}
