/**
 * Report / block from the chat thread (moved out of ChatThreadScreen): the report form, and the
 * shared block flow (useBlockUser: confirm, one request at a time, safety event, analytics, toast).
 */

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../../design';
import { t } from '../../i18n';
import { useBlockUser } from '../safety/useBlockUser';
import { emitUserBlocked, isUserBlocked, subscribeUserBlocked } from '../../services/safetyEvents';

export type SafetyAction = 'report' | 'block';

export function useThreadSafety(otherUserId: string | null | undefined, otherUserName: string) {
  const [reportOpen, setReportOpen] = useState(false);
  const [safetyBlocked, setSafetyBlocked] = useState(() => !!otherUserId && isUserBlocked(otherUserId));
  const { confirmBlock: block } = useBlockUser();
  const toast = useToast();

  // Blocked/reported elsewhere (e.g. from the public profile screen) while this thread is open.
  useEffect(() => {
    if (!otherUserId) return undefined;
    return subscribeUserBlocked((id) => {
      if (id === otherUserId) setSafetyBlocked(true);
    });
  }, [otherUserId]);

  const confirmBlock = useCallback(() => {
    if (otherUserId) block(otherUserId, otherUserName, () => setSafetyBlocked(true));
  }, [block, otherUserId, otherUserName]);

  const onSafetyAction = useCallback(
    (action: SafetyAction) => {
      if (!otherUserId) {
        toast.show({ message: t('safety.unknownUser'), tone: 'error' });
        return;
      }
      if (action === 'report') setReportOpen(true);
      else confirmBlock();
    },
    [otherUserId, confirmBlock, toast]
  );

  const onReported = useCallback(() => {
    setReportOpen(false);
    if (otherUserId) emitUserBlocked(otherUserId);
    setSafetyBlocked(true);
  }, [otherUserId]);

  return {
    safetyBlocked,
    reportOpen,
    closeReport: () => setReportOpen(false),
    onReported,
    onSafetyAction,
  };
}
