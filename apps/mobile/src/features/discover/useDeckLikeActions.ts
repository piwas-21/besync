import { useCallback, useEffect, useState } from 'react';
import type { LikeContent } from '../../api/discover';
import { isProfilePaused, isYourTurnLimit } from '../../api/apiError';
import { syncSignalApi, type SyncSignalItem } from '../../api/syncSignal';
import { useToast } from '../../design';
import { t } from '../../i18n';
import { mapSyncSignalError } from '../../utils/syncSignal';
import { sameLikeTarget, type LikeTarget } from './likeTarget';
import type { useDiscoverDeck } from './useDiscoverDeck';

export interface Limit {
  count: number;
  cap: number;
}

/** A like that was refused while paused: its notes come back when the same like is opened again. */
interface LikeDraft {
  profileId: string;
  target: LikeTarget;
  note: string;
  privateNote: string;
}

type Deck = ReturnType<typeof useDiscoverDeck>;

interface Params {
  current: Deck['current'];
  like: Deck['like'];
  removeProfile: Deck['removeProfile'];
  setNotice: (notice: string | null) => void;
  setPausedNotice: (paused: boolean) => void;
}

/** The like sheet's state (target, your-turn limit, paused draft) and its like / Sync Signal submit logic. */
export function useDeckLikeActions({ current, like, removeProfile, setNotice, setPausedNotice }: Readonly<Params>) {
  const toast = useToast();
  const [likeTarget, setLikeTarget] = useState<LikeTarget | null>(null);
  const [limit, setLimit] = useState<Limit | null>(null);
  const [draft, setDraft] = useState<LikeDraft | null>(null);
  const prefill =
    draft && current && likeTarget && draft.profileId === current.id && sameLikeTarget(draft.target, likeTarget)
      ? draft
      : null;

  // The draft belongs to one card: a different card starts empty.
  const currentId = current?.id;
  useEffect(() => {
    setDraft((previous) => (previous && previous.profileId !== currentId ? null : previous));
  }, [currentId]);

  const submitLike = useCallback(
    async (content: LikeContent): Promise<string | null> => {
      if (!current) return t('discover.deck.sendFailed');
      const outcome = await like(current, content);
      if (outcome.kind === 'failed') return t('discover.deck.sendFailed');
      const sentFrom = likeTarget;
      setLikeTarget(null);
      if (outcome.kind === 'paused') {
        // The card stays and the notice offers Resume. The sheet closes (it would cover the
        // notice), so the notes are kept for when the same like is opened again.
        setPausedNotice(true);
        if (sentFrom) {
          setDraft({
            profileId: current.id,
            target: sentFrom,
            note: content.note ?? '',
            privateNote: content.privateNote ?? '',
          });
        }
        return null;
      }
      // Sent, or the person is gone: nothing to keep. (The your-turn limit keeps an existing draft.)
      if (outcome.kind !== 'yourTurnLimit') setDraft(null);
      if (outcome.kind === 'unavailable') setNotice(t('discover.deck.gone'));
      if (outcome.kind === 'yourTurnLimit') setLimit({ count: outcome.count, cap: outcome.cap });
      return null;
    },
    [current, like, likeTarget, setNotice, setPausedNotice],
  );

  /** The comment from the like sheet, sent as a Sync Signal (its own daily limit; the card goes on success). */
  const submitSignal = useCallback(
    async (message: string, item?: SyncSignalItem): Promise<string | null> => {
      if (!current) return t('discover.deck.sendFailed');
      try {
        await syncSignalApi.send(current.id, message, item);
      } catch (err) {
        const limitFound = isYourTurnLimit(err);
        if (limitFound) {
          setLikeTarget(null);
          setLimit(limitFound);
          return null;
        }
        if (isProfilePaused(err)) {
          setLikeTarget(null);
          setPausedNotice(true);
          return null;
        }
        const info = mapSyncSignalError(err);
        if (info.action === 'removeProfile') {
          setLikeTarget(null);
          setNotice(t('discover.deck.gone'));
          removeProfile(current.id);
          return null;
        }
        return info.message;
      }
      setLikeTarget(null);
      setDraft(null);
      // The signal made no Like row; drop the card so a second send (409) is not possible from the deck.
      removeProfile(current.id);
      toast.show({ message: t('discover.signal.sent', { name: current.displayName }), tone: 'success' });
      return null;
    },
    [current, removeProfile, toast, setNotice, setPausedNotice],
  );

  /** Closed without sending: edits to a prefilled draft stay (an emptied one is dropped). */
  const onLikeClose = useCallback(
    (notes: { note: string; privateNote: string }) => {
      if (prefill && current && likeTarget) {
        setDraft(
          notes.note || notes.privateNote
            ? { profileId: current.id, target: likeTarget, note: notes.note, privateNote: notes.privateNote }
            : null,
        );
      }
      setLikeTarget(null);
    },
    [prefill, current, likeTarget],
  );

  return { likeTarget, setLikeTarget, limit, setLimit, prefill, submitLike, submitSignal, onLikeClose };
}
