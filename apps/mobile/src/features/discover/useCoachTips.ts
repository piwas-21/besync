import { useEffect, useState } from 'react';
import { syncSignalApi } from '../../api/syncSignal';
import { t } from '../../i18n';
import { useFirstUseHint } from './useFirstUseHint';

/** The first-use tips, in the order they appear. Each one points at its own control. */
export type CoachTip = 'likes' | 'signal';

interface TipState {
  /** The likes-left tip has not been seen and there is a daily allowance to talk about. */
  likesDue: boolean;
  /** The Sync Signal tip has not been seen. */
  signalDue: boolean;
  /** The Sync Signal limit is known, so its text is complete. */
  signalReady: boolean;
}

/** At most one tip at a time: likes first, then the Sync Signal one. Null when nothing is due. */
export function pickActiveTip({ likesDue, signalDue, signalReady }: TipState): CoachTip | null {
  if (likesDue) return 'likes';
  if (signalDue && signalReady) return 'signal';
  return null;
}

export interface ActiveCoachTip {
  kind: CoachTip;
  text: string;
  dismiss: () => void;
}

/**
 * The tip to show right now, or null: the likes-left tip (anchored to the header), then, once that is
 * dismissed, the Sync Signal tip (anchored to its button). Each is remembered per person and shown once.
 */
export function useCoachTips(userId: string | undefined, dailyLimit: number): ActiveCoachTip | null {
  const likes = useFirstUseHint('today', userId);
  const signal = useFirstUseHint('signal', userId);
  /** Free Sync Signals a day (1 free, 5 Premium) from the server; null when it could not be read. */
  const [signalLimit, setSignalLimit] = useState<number | null | undefined>(undefined);
  const signalDue = signal.visible;

  useEffect(() => {
    setSignalLimit(undefined);
  }, [userId]);

  useEffect(() => {
    if (!signalDue) return undefined;
    let active = true;
    syncSignalApi
      .getRemaining()
      .then((r) => active && setSignalLimit(r.dailyLimit > 0 ? r.dailyLimit : null))
      .catch(() => active && setSignalLimit(null));
    return () => {
      active = false;
    };
  }, [signalDue, userId]);

  const kind = pickActiveTip({
    likesDue: likes.visible && dailyLimit > 0,
    signalDue,
    signalReady: signalLimit !== undefined,
  });
  if (kind === 'likes') {
    return { kind, text: t('discover.deck.todayTip', { total: dailyLimit }), dismiss: likes.dismiss };
  }
  if (kind === 'signal') {
    return {
      kind,
      text:
        signalLimit === null || signalLimit === undefined
          ? t('discover.hint.signalPlain')
          : t('discover.hint.signal', { limit: signalLimit }),
      dismiss: signal.dismiss,
    };
  }
  return null;
}
