/**
 * Opens the chat thread for a date push (DATE_PLAN, DATE_CHECK_IN).
 *
 * Those pushes carry no name or user id (lock-screen safe). The thread opens at once with a
 * neutral title; the other person is then looked up in the conversation list (core-api has no
 * single-conversation endpoint) and, if that thread is still in the stack, the params are filled in.
 * A failed or empty lookup leaves the neutral title.
 */

import { CommonActions } from '@react-navigation/native';
import { navigationRef } from './navigationRef';
import { chatApi, getOtherParticipant } from '../api/chat';
import { t } from '../i18n';

type RouteLike = { key?: string; name?: string; params?: object; state?: StateLike };
type StateLike = { routes?: RouteLike[] };

function findRoute(state: StateLike | undefined, key: string): RouteLike | undefined {
  for (const r of state?.routes ?? []) {
    if (r.key === key) return r;
    const nested = findRoute(r.state, key);
    if (nested) return nested;
  }
  return undefined;
}

/**
 * True while the route with this key is still the thread of this conversation. NAVIGATE to
 * 'ChatThread' reuses the focused route's key and only swaps its params, so the key alone does not
 * say whose thread it is.
 */
function isStillThread(key: string, conversationId: string): boolean {
  const route = findRoute(navigationRef.getRootState(), key);
  return (
    route?.name === 'ChatThread' &&
    (route.params as { conversationId?: string } | undefined)?.conversationId === conversationId
  );
}

/** Key of the thread route just opened, or undefined when that thread is not on top. */
function openedThreadKey(conversationId: string): string | undefined {
  const route = navigationRef.getCurrentRoute();
  const matches =
    route?.name === 'ChatThread' &&
    (route.params as { conversationId?: string } | undefined)?.conversationId === conversationId;
  return matches ? route?.key : undefined;
}

export function openPlanThread(conversationId: string, myUserId: string | undefined): void {
  navigationRef.navigate('ChatThread', {
    conversationId,
    otherUserId: null,
    otherUserName: t('dates.push.fallbackName'),
    otherUserPhotoUrl: null,
  });
  const routeKey = openedThreadKey(conversationId);
  if (!myUserId || !routeKey) return;
  chatApi
    .getConversations()
    .then((list) => {
      const conversation = list.find((c) => c.id === conversationId);
      if (!conversation) return;
      const other = getOtherParticipant(conversation, myUserId);
      // Address the thread by its route key: it still gets the name when another screen was
      // pushed over it, and nothing happens once the thread has left the stack
      // or its route now shows another conversation.
      if (!other.id || !isStillThread(routeKey, conversationId)) return;
      navigationRef.dispatch({
        ...CommonActions.setParams({
          otherUserId: other.id,
          otherUserName: other.name,
          otherUserPhotoUrl: other.photoUrl,
        }),
        source: routeKey,
      });
    })
    .catch(() => undefined);
}
