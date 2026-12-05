/**
 * Push tap handler
 *
 * Renders nothing. When the user taps a push notification (app in the background,
 * or the tap that cold-started the app) it opens the matching screen:
 * a message, a date plan or a date check-in goes to that ChatThread, a match goes to the Chat tab.
 *
 * Rendered inside NavigationContainer; acts only while signed in and once the
 * navigator is ready, and handles each tap once.
 */

import React, { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { navigationRef } from './navigationRef';
import { useAuth } from '../contexts/AuthContext';
import { openPlanThread } from './openPlanThread';
import { parseNotificationTarget } from '../services/notificationTarget';

interface PushTapHandlerProps {
  isAuthenticated: boolean;
  isNavigationReady: boolean;
}

// Module-level on purpose: the navigator remounts around login/logout, and a tap
// that was already handled must not navigate again.
let lastHandledId: string | null = null;

export const PushTapHandler: React.FC<PushTapHandlerProps> = ({
  isAuthenticated,
  isNavigationReady,
}) => {
  const response = Notifications.useLastNotificationResponse();
  const { user } = useAuth();
  const myUserId = user?.id;

  useEffect(() => {
    if (!response || !isNavigationReady || !navigationRef.isReady()) return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;

    const id = response.notification.request.identifier;
    if (lastHandledId === id) return;
    lastHandledId = id;

    // A tap while signed out is dropped: it must not fire later, after the next login.
    if (!isAuthenticated) return;

    const target = parseNotificationTarget(response.notification.request.content.data);
    if (!target) return;

    if (target.kind === 'message' || target.kind === 'datePlan') {
      // Already looking at this conversation: do not stack a second thread on top.
      const current = navigationRef.getCurrentRoute();
      if (
        current?.name === 'ChatThread' &&
        (current.params as { conversationId?: string } | undefined)?.conversationId ===
          target.conversationId
      ) {
        return;
      }
      if (target.kind === 'datePlan') {
        openPlanThread(target.conversationId, myUserId);
        return;
      }
      navigationRef.navigate('ChatThread', {
        conversationId: target.conversationId,
        otherUserId: target.otherUserId,
        otherUserName: target.otherUserName,
        otherUserPhotoUrl: null,
      });
    } else {
      navigationRef.navigate('Main', { screen: 'Chat' });
    }
  }, [response, isAuthenticated, isNavigationReady, myUserId]);

  return null;
};
