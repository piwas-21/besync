/**
 * Live updates of a conversation's date plan for `useDatePlan`. The event reaches every socket of the
 * user, so other conversations are ignored.
 */
import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Socket } from 'socket.io-client';
import type { DatePlan } from '../api/datePlan';
import { getChatSocket, WS_EVENTS } from '../services/chatSocket';
import { withOwnCheckIn, type DatePlanUpdatedPayload } from './datePlanModel';

export function useDatePlanLive(
  conversationId: string,
  refresh: () => Promise<void>,
  setPlan: Dispatch<SetStateAction<DatePlan | null>>,
): void {
  const navigation = useNavigation();

  // Same mechanism as useChatThread.attach(): the shared socket is torn down when another thread
  // closes (disconnectChatSocket) and rebuilt on demand, so the listeners are bound to whatever
  // getChatSocket() returns now, again on app foreground and screen focus, and the plan is read
  // again afterwards (an update may have been missed meanwhile).
  useEffect(() => {
    let cancelled = false;
    let bound: Socket | null = null;
    const onUpdated = (payload: DatePlanUpdatedPayload) => {
      if (payload?.conversationId !== conversationId || !payload.plan) return;
      setPlan((current) => withOwnCheckIn(payload.plan, current));
    };
    const onConnect = () => {
      void refresh();
    };
    const unbind = () => {
      bound?.off(WS_EVENTS.DATE_PLAN_UPDATED, onUpdated);
      bound?.off('connect', onConnect);
      bound = null;
    };
    const attach = async (resume: boolean) => {
      try {
        const sock = await getChatSocket();
        if (cancelled) return;
        const replaced = bound !== null && bound !== sock;
        if (bound !== sock) {
          unbind();
          sock.on(WS_EVENTS.DATE_PLAN_UPDATED, onUpdated);
          sock.on('connect', onConnect);
          bound = sock;
        }
        if (resume || replaced) void refresh();
      } catch {
        // no socket: the plan still loads and changes over REST
      }
    };
    void attach(false);

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void attach(true);
    });
    const offFocus = navigation.addListener('focus', () => void attach(true));
    return () => {
      cancelled = true;
      appSub.remove();
      offFocus();
      unbind();
    };
  }, [conversationId, refresh, navigation]);
}
