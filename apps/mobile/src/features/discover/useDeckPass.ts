import { useCallback, useEffect, useRef, useState } from 'react';
import type { DiscoveryProfile } from '../../api/discover';
import { useToast } from '../../design';
import { t } from '../../i18n';
import type { UndoOutcome } from './useDiscoverDeck';
import { useProfileSafety, type ProfileSafety } from './useProfileSafety';

interface PassingDeck {
  pass: (profile: DiscoveryProfile) => void;
  undo: () => Promise<UndoOutcome>;
  canUndo: boolean;
}

export interface UndoToastModel {
  name: string;
  seq: number;
  onUndo: () => void;
  onExpire: () => void;
  busy: boolean;
}

export interface DeckPass {
  /** Passes the current card and offers Undo (the Pass button). */
  passCurrent: () => void;
  undoToast: UndoToastModel | null;
  /** The safety sheet: Hide passes the person the sheet was opened for, even after the deck moved on. */
  safety: ProfileSafety;
}

/**
 * Pass with its Undo toast, plus the Discover safety sheet. The sheet freezes the card it was
 * opened on, so Hide passes that person even when the deck advanced behind the open sheet.
 */
export function useDeckPass(deck: PassingDeck, current: DiscoveryProfile | null): DeckPass {
  const toast = useToast();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  /** The pass that can be taken back from the toast; seq restarts its five seconds on every pass. */
  const [undoOffer, setUndoOffer] = useState<{ seq: number; name: string } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const undoSeq = useRef(0);
  const { pass, undo, canUndo } = deck;

  const passCard = useCallback(
    (card: DiscoveryProfile) => {
      pass(card);
      setUndoOffer({ seq: ++undoSeq.current, name: card.displayName });
    },
    [pass],
  );
  const passCurrent = useCallback(() => {
    if (current) passCard(current);
  }, [current, passCard]);

  const frozen = useRef<DiscoveryProfile | null>(null);
  const onHide = useCallback(() => {
    const card = frozen.current;
    if (card) passCard(card);
  }, [passCard]);
  const base = useProfileSafety(current?.id ?? '', current?.displayName ?? '', { onHide });
  const { open: openBase } = base;
  const open = useCallback(() => {
    frozen.current = current;
    openBase();
  }, [current, openBase]);
  const safety: ProfileSafety = { open, sheetProps: base.sheetProps };

  const onUndo = useCallback(
    async (offerName: string) => {
      setUndoBusy(true);
      const outcome = await undo();
      if (mounted.current) setUndoBusy(false);
      if (outcome.kind === 'restored') setUndoOffer(null);
      else if (outcome.kind === 'unavailable') toast.show({ message: t('discover.undo.gone') });
      else if (outcome.kind === 'failed') {
        toast.show({ message: t('discover.undo.failed'), tone: 'error' });
        // Bring the Undo button back for a fresh five seconds so the person can try again, also when
        // the window ran out while the request was in flight.
        setUndoOffer({ name: offerName, seq: ++undoSeq.current });
      }
    },
    [undo, toast],
  );

  const undoToast =
    canUndo && undoOffer
      ? {
          name: undoOffer.name,
          seq: undoOffer.seq,
          onUndo: () => void onUndo(undoOffer.name),
          onExpire: () => setUndoOffer(null),
          busy: undoBusy,
        }
      : null;
  return { passCurrent, undoToast, safety };
}
