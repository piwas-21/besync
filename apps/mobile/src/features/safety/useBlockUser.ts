/**
 * The one block flow (T-076): a native confirm (destructive Block), then a single-flight request,
 * the analytics event and the shared safety event. A failure shows a toast.
 * Used by the chat thread and the Discover / public-profile overflow sheet.
 */

import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { safetyApi, getSafetyErrorMessage } from '../../api/safety';
import { useToast } from '../../design';
import { t } from '../../i18n';
import { track } from '../../services/analytics';
import { emitUserBlocked } from '../../services/safetyEvents';

export interface BlockUser {
  /**
   * Ask, then block. `onBlocked` runs after the block went through. `onFailed` runs after the
   * request failed (the toast is already shown): a caller whose modal would hide the toast closes it there.
   */
  confirmBlock(userId: string, userName: string, onBlocked?: () => void, onFailed?: () => void): void;
  /** True while a block request is running. */
  blocking: boolean;
}

export function useBlockUser(): BlockUser {
  const toast = useToast();
  const [blocking, setBlocking] = useState(false);
  const inFlight = useRef(false);

  const confirmBlock = useCallback(
    (userId: string, userName: string, onBlocked?: () => void, onFailed?: () => void) => {
      if (inFlight.current) return;
      const block = async () => {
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
          onFailed?.();
        } finally {
          inFlight.current = false;
          setBlocking(false);
        }
      };
      Alert.alert(t('safety.block.title'), t('safety.block.message', { name: userName }), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('safety.block.confirm'), style: 'destructive', onPress: block },
      ]);
    },
    [toast],
  );

  return { confirmBlock, blocking };
}
