/**
 * Pass with Undo for `useDiscoverDeck` (T-170): a pass can be taken back until a like, a block of
 * that person or a successful undo ends it. An undo waits for the pass call so the server has it first.
 */

import { useCallback, useRef, useState, type Dispatch, type MutableRefObject } from 'react';
import { NOTHING_TO_UNDO, UNDO_UNAVAILABLE, discoveryApi, type DiscoveryProfile } from '../../api/discover';
import { getApiErrorCode } from '../../api/apiError';
import type { DeckAction, UndoOutcome } from './deckState';

export function useDeckUndo(dispatch: Dispatch<DeckAction>, mounted: MutableRefObject<boolean>) {
  const [canUndo, setCanUndo] = useState(false);
  /** Who the undoable pass was on, to drop the button when that person is blocked. */
  const lastPassedId = useRef<string | null>(null);
  /** The in-flight pass call: an undo waits for it so the server has the pass first. */
  const pendingPass = useRef<Promise<unknown>>(Promise.resolve());
  const undoing = useRef(false);

  const pass = useCallback((profile: DiscoveryProfile) => {
    dispatch({ type: 'advance', id: profile.id, spentPick: false });
    lastPassedId.current = profile.id;
    setCanUndo(true);
    pendingPass.current = discoveryApi.pass(profile.id).catch(() => undefined);
  }, [dispatch]);

  const undo = useCallback(async (): Promise<UndoOutcome> => {
    if (undoing.current) return { kind: 'busy' };
    undoing.current = true;
    try {
      await pendingPass.current;
      const profile = await discoveryApi.undoPass();
      if (mounted.current) {
        dispatch({ type: 'restore', profile });
        setCanUndo(false);
      }
      lastPassedId.current = null;
      return { kind: 'restored' };
    } catch (err) {
      const code = getApiErrorCode(err);
      if (code === NOTHING_TO_UNDO || code === UNDO_UNAVAILABLE) {
        lastPassedId.current = null;
        if (mounted.current) setCanUndo(false);
        return { kind: 'unavailable' };
      }
      return { kind: 'failed' };
    } finally {
      undoing.current = false;
    }
  }, [dispatch, mounted]);

  /** A like ends the undoable pass (the server clears it too). */
  const endUndo = useCallback(() => {
    lastPassedId.current = null;
    if (mounted.current) setCanUndo(false);
  }, [mounted]);

  /** A blocked or reported person can never come back, so there is nothing left to undo. */
  const forgetBlocked = useCallback((id: string) => {
    if (lastPassedId.current === null || lastPassedId.current === id) {
      lastPassedId.current = null;
      setCanUndo(false);
    }
  }, []);

  return { canUndo, pass, undo, endUndo, forgetBlocked };
}
