/**
 * Report / block from the chat thread: which step the shared SafetySheet opens at (the header menu's
 * Report opens the reason step, Block opens the block confirm) and the thread's blocked state.
 */

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../../design';
import { t } from '../../i18n';
import type { SafetyEntry } from '../safety/useSafetyFlow';
import { isUserBlocked, subscribeUserBlocked } from '../../services/safetyEvents';

export type SafetyAction = 'report' | 'block';

const ENTRY: Record<SafetyAction, SafetyEntry> = { report: 'reason', block: 'blockConfirm' };

export function useThreadSafety(otherUserId: string | null | undefined) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [initialStep, setInitialStep] = useState<SafetyEntry>('reason');
  const [safetyBlocked, setSafetyBlocked] = useState(() => !!otherUserId && isUserBlocked(otherUserId));
  const toast = useToast();

  // Blocked or reported (from this sheet, or elsewhere such as the public profile screen) while the thread is open.
  useEffect(() => {
    if (!otherUserId) return undefined;
    return subscribeUserBlocked((id) => {
      if (id === otherUserId) setSafetyBlocked(true);
    });
  }, [otherUserId]);

  const onSafetyAction = useCallback(
    (action: SafetyAction) => {
      if (!otherUserId) {
        toast.show({ message: t('safety.unknownUser'), tone: 'error' });
        return;
      }
      setInitialStep(ENTRY[action]);
      setSheetOpen(true);
    },
    [otherUserId, toast],
  );

  const closeSheet = useCallback(() => setSheetOpen(false), []);
  const onDone = useCallback(() => setSafetyBlocked(true), []);

  return { safetyBlocked, sheetOpen, initialStep, closeSheet, onDone, onSafetyAction };
}
