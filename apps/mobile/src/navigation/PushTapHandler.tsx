/**
 * Push tap handler
 *
 * Renders nothing. When the user taps a push notification (app in the background,
 * or the tap that cold-started the app) it opens the matching screen:
 * a message or a date plan goes to that ChatThread, a match goes to the Chat tab.
 *
 * Rendered inside NavigationContainer; acts only while signed in and once the
 * navigator is ready, and handles each tap once.
 */

import React, { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { navigationRef } from './navigationRef';
import { CommonActions } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { chatApi, getOtherParticipant } from '../api/chat';
import { t } from '../i18n';
import { parseNotificationTarget } from '../services/notificationTarget';

interface PushTapHandlerProps {
  isAuthenticated: boolean;
  isNavigationReady: boolean;
}

// Module-level on purpose: the navigator remounts around login/logout, and a tap
// that was already handled must not navigate again.
let lastHandledId: string | null = null;

/**
 * A DATE_PLAN push has no name or user id (lock-screen safe). The thread opens at once with a
 * neutral title; the other person is then looked up in the conversation list and, if that thread
 * is still on top, the params are filled in. A failed lookup leaves the neutral title.
 */
function openDatePlanThread(conversationId: string, myUserId: string | undefined): void {
  navigationRef.navigate('ChatThread', {
    conversationId,
    otherUserId: null,
    otherUserName: t('dates.push.fallbackName'),
    otherUserPhotoUrl: null,
  });
  if (!myUserId) return;
  chatApi
    .getConversations()
    .then((list) => {
      const conversation = list.find((c) => c.id === conversationId);
      if (!conversation) return;
      const other = getOtherParticipant(conversation, myUserId);
      const route = navigationRef.getCurrentRoute();
      const onThread =
        route?.name === 'ChatThread' &&
        (route.params as { conversationId?: string } | undefined)?.conversationId === conversationId;
      if (!other.id || !onThread) return;
      navigationRef.dispatch(
        CommonActions.setParams({
          otherUserId: other.id,
          otherUserName: other.name,
          otherUserPhotoUrl: other.photoUrl,
        }),
      );
    })
    .catch(() => undefined);
}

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
        openDatePlanThread(target.conversationId, myUserId);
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
