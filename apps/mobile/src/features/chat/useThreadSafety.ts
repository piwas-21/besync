/**
 * Report / block from the chat thread (moved unchanged out of ChatThreadScreen): the confirm
 * dialog, one block request at a time, the shared safety event and the analytics event.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { safetyApi, getSafetyErrorMessage } from '../../api/safety';
import { track } from '../../services/analytics';
import { emitUserBlocked, isUserBlocked, subscribeUserBlocked } from '../../services/safetyEvents';

export type SafetyAction = 'report' | 'block';

export function useThreadSafety(otherUserId: string | null | undefined, otherUserName: string) {
  const [reportOpen, setReportOpen] = useState(false);
  const [safetyBlocked, setSafetyBlocked] = useState(() => !!otherUserId && isUserBlocked(otherUserId));
  const blockInFlight = useRef(false);

  // Blocked/reported elsewhere (e.g. from the public profile screen) while this thread is open.
  useEffect(() => {
    if (!otherUserId) return undefined;
    return subscribeUserBlocked((id) => {
      if (id === otherUserId) setSafetyBlocked(true);
    });
  }, [otherUserId]);

  const confirmBlock = useCallback(() => {
    if (!otherUserId) return;
    Alert.alert(
      'Block User',
      `Block ${otherUserName}? They won't be able to see your profile or contact you. You can unblock them in Settings.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            if (blockInFlight.current) return;
            blockInFlight.current = true;
            try {
              await safetyApi.blockUser(otherUserId);
              track('block_submitted');
              emitUserBlocked(otherUserId);
              setSafetyBlocked(true);
            } catch (err) {
              Alert.alert(
                'Error',
                getSafetyErrorMessage(err, 'Failed to block user. Please try again.')
              );
            } finally {
              blockInFlight.current = false;
            }
          },
        },
      ]
    );
  }, [otherUserId, otherUserName]);

  const onSafetyAction = useCallback(
    (action: SafetyAction) => {
      if (!otherUserId) {
        Alert.alert('Error', 'Could not identify this user. Please try again later.');
        return;
      }
      if (action === 'report') setReportOpen(true);
      else confirmBlock();
    },
    [otherUserId, confirmBlock]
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
