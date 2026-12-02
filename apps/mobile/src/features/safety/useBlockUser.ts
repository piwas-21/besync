/**
 * The one block request (T-076, T-227): a single-flight call, the analytics event and the shared
 * safety event. The confirmation is the in-sheet step of SafetySheet, so there is no native Alert
 * here. A failure shows a toast.
 */

import { useCallback, useRef, useState } from 'react';
import { safetyApi, getSafetyErrorMessage } from '../../api/safety';
import { useToast } from '../../design';
import { t } from '../../i18n';
import { track } from '../../services/analytics';
import { emitUserBlocked } from '../../services/safetyEvents';

export interface BlockUser {
  /**
   * Block now (the caller already confirmed). `onBlocked` runs after the block went through; a
   * failure shows a toast instead. A second call while one is running does nothing.
   */
  blockUser(userId: string, onBlocked?: () => void): Promise<void>;
  /** True while a block request is running. */
  blocking: boolean;
}

export function useBlockUser(): BlockUser {
  const toast = useToast();
  const [blocking, setBlocking] = useState(false);
  const inFlight = useRef(false);

  const blockUser = useCallback(
    async (userId: string, onBlocked?: () => void) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setBlocking(true);
      try {
        await safetyApi.blockUser(userId);
        track('block_submitted');
        emitUserBlocked(userId);
        onBlocked?.();
      } catch (err) {
        toast.show({ message: getSafetyErrorMessage(err, t('safety.block.failed')), tone: 'error' });
      } finally {
        inFlight.current = false;
        setBlocking(false);
      }
    },
    [toast],
  );

  return { blockUser, blocking };
}
