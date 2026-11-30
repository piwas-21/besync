import { useCallback, useEffect, useState } from 'react';
import { storage } from '../../utils/storage';

export type FirstUseHint = 'signal' | 'today';

/** One key per person and hint: a second account on the same phone sees its own first-use lines. */
export const hintStorageKey = (hint: FirstUseHint, userId: string): string => `besync.discover.hint.${hint}.${userId}`;

export interface FirstUseHintState {
  /** True only once storage says this person has not seen the hint yet. Hidden while loading and without a user. */
  visible: boolean;
  /** Hides it now and remembers that on this device (best effort). */
  dismiss: () => void;
}

/** A first-use line shown once per person. A storage failure reads as "not seen yet". */
export function useFirstUseHint(hint: FirstUseHint, userId: string | undefined): FirstUseHintState {
  const [seen, setSeen] = useState<boolean | null>(null);

  useEffect(() => {
    setSeen(null);
    if (!userId) return undefined;
    let active = true;
    storage
      .getItem(hintStorageKey(hint, userId))
      .then((stored) => active && setSeen(stored === '1'))
      .catch(() => active && setSeen(false));
    return () => {
      active = false;
    };
  }, [hint, userId]);

  const dismiss = useCallback(() => {
    setSeen(true);
    if (!userId) return;
    storage.setItem(hintStorageKey(hint, userId), '1').catch(() => undefined);
  }, [hint, userId]);

  return { visible: seen === false, dismiss };
}
