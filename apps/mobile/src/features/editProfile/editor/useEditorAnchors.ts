import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditProfileParams, EditorAnchor } from './anchors';

/** Space kept above the anchored row so it does not touch the top edge. */
export const SCROLL_MARGIN = 12;
/** How long the anchored row flashes. */
export const HIGHLIGHT_MS = 1300;
/** A layout shift (the photos finishing their load) re-aligns the scroll only within this window. */
const REALIGN_WINDOW_MS = 2500;

/**
 * Deep-link anchoring: each row or section reports where it is; when the route's params carry a new
 * `focus`, the editor scrolls there once (also on an editor that is already mounted) and flashes the
 * row. Positions live in refs and the scroll runs in an effect, so a param change after mount works
 * the same as the first one. If the content above grows right afterwards and the person has not
 * touched the scroll, the position is corrected.
 */
export function useEditorAnchors(params: EditProfileParams | undefined, scrollTo: (y: number) => void) {
  const focus = params?.focus;
  const getters = useRef(new Map<EditorAnchor, () => number>());
  const [layoutTick, setLayoutTick] = useState(0);
  const [highlight, setHighlight] = useState<EditorAnchor | null>(null);
  const handled = useRef<EditProfileParams | undefined>(undefined);
  const aligned = useRef({ y: -1, at: 0, touched: false });

  const report = useCallback((anchor: EditorAnchor, getY: () => number) => {
    getters.current.set(anchor, getY);
    setLayoutTick((n) => n + 1);
  }, []);

  /** Scrolls to a row or section and flashes it (the coaching cards); a no-op until it has reported its place. */
  const jump = useCallback(
    (anchor: EditorAnchor) => {
      const getY = getters.current.get(anchor);
      if (!getY) return;
      // The person asked for this position: a late layout shift must not move it again.
      aligned.current.touched = true;
      scrollTo(Math.max(0, getY() - SCROLL_MARGIN));
      setHighlight(anchor);
    },
    [scrollTo],
  );

  const onUserScroll = useCallback(() => {
    aligned.current.touched = true;
  }, []);

  useEffect(() => {
    if (!focus) return;
    const getY = getters.current.get(focus);
    if (!getY) return;
    const y = Math.max(0, getY() - SCROLL_MARGIN);
    if (handled.current === params) {
      const state = aligned.current;
      if (!state.touched && state.y !== y && Date.now() - state.at < REALIGN_WINDOW_MS) {
        state.y = y;
        scrollTo(y);
      }
      return;
    }
    handled.current = params;
    aligned.current = { y, at: Date.now(), touched: false };
    scrollTo(y);
    setHighlight(focus);
  }, [focus, params, layoutTick, scrollTo]);

  useEffect(() => {
    if (!highlight) return undefined;
    const id = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => clearTimeout(id);
  }, [highlight]);

  return { highlight, report, onUserScroll, jump };
}
