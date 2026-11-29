/**
 * Opens the chat thread for a date push (DATE_PLAN, DATE_CHECK_IN).
 *
 * Those pushes carry no name or user id (lock-screen safe). The thread opens at once with a
 * neutral title; the other person is then looked up in the conversation list (core-api has no
 * single-conversation endpoint) and, if that thread is still on top, the params are filled in.
 * A failed or empty lookup leaves the neutral title.
 */

import { CommonActions } from '@react-navigation/native';
import { navigationRef } from './navigationRef';
import { chatApi, getOtherParticipant } from '../api/chat';
import { t } from '../i18n';

function isThreadOnTop(conversationId: string): boolean {
  const route = navigationRef.getCurrentRoute();
  return (
    route?.name === 'ChatThread' &&
    (route.params as { conversationId?: string } | undefined)?.conversationId === conversationId
  );
}

export function openPlanThread(conversationId: string, myUserId: string | undefined): void {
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
      if (!other.id || !isThreadOnTop(conversationId)) return;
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
