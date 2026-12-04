/**
 * Sending for useChatThread: text and voice messages over the socket, and the typing signal.
 */

import { useCallback } from 'react';
import type { Message } from '../api';
import { t } from '../i18n';
import { emitWithAck, SocketAckError, WS_EVENTS } from '../services/chatSocket';
import { TYPING_IDLE_MS, CLOSED_CODE, errorMessage, isRefusal, mergeMessages } from './chatThreadHelpers';
import type { SendFields } from './chatThreadHelpers';
import type { ThreadRefs, ThreadSetters } from './useChatThreadState';

interface SendArgs {
  conversationId: string;
  refs: ThreadRefs;
  set: ThreadSetters;
  block: (reason: string) => void;
}

export function useChatThreadSend({ conversationId, refs, set, block }: SendArgs) {
  /** Emits one message; `failure` is the neutral line when the server's refusal is not a known state. */
  const deliver = useCallback(
    async (fields: SendFields, failure?: string): Promise<boolean> => {
      const sock = refs.socketRef.current;
      // A closed chat is read-only: nothing is sent (the server would refuse it anyway).
      if (refs.blockedRef.current || refs.closedRef.current) return false;
      if (!sock?.connected || !refs.joinedRef.current) {
        // No REST send endpoint exists, so sending requires the socket.
        set.setError(t('errors.chat.offline'));
        return false;
      }
      try {
        const ack = await emitWithAck(sock, WS_EVENTS.SEND_MESSAGE, {
          conversationId,
          ...fields,
        });
        if (ack.message) set.setMessages((prev) => mergeMessages(prev, [ack.message as Message]));
        set.setError(null);
        return true;
      } catch (err) {
        if (err instanceof SocketAckError && err.code === CLOSED_CODE) {
          // Closed kindly (maybe from another device): the thread turns read-only, no error.
          set.setClosedLive(true);
          return false;
        }
        const msg = failure ?? errorMessage(err, 'Failed to send message');
        if (isRefusal(err)) block(errorMessage(err, msg));
        else set.setError(msg);
        return false;
      }
    },
    [conversationId, block, refs, set]
  );

  const sendMessage = useCallback(
    (content: string): Promise<boolean> => {
      const text = content.trim();
      return text ? deliver({ content: text }) : Promise.resolve(false);
    },
    [deliver]
  );

  /** Sends an uploaded voice message (the file is already in storage under `voiceKey`). */
  const sendVoiceMessage = useCallback(
    ({ voiceKey, durationSec }: { voiceKey: string; durationSec: number }): Promise<boolean> =>
      deliver(
        { content: '', isVoiceNote: true, voiceKey, voiceDurationSec: durationSec },
        t('chat.voice.sendFailed')
      ),
    [deliver]
  );

  const notifyTyping = useCallback(
    (isTyping: boolean) => {
      const sock = refs.socketRef.current;
      if (!sock?.connected || refs.blockedRef.current || refs.closedRef.current) return;
      if (refs.typingIdleRef.current) clearTimeout(refs.typingIdleRef.current);
      if (isTyping) {
        if (!refs.isTypingSentRef.current) {
          refs.isTypingSentRef.current = true;
          sock.emit(WS_EVENTS.TYPING, { conversationId, isTyping: true });
        }
        refs.typingIdleRef.current = setTimeout(() => notifyTyping(false), TYPING_IDLE_MS);
      } else if (refs.isTypingSentRef.current) {
        refs.isTypingSentRef.current = false;
        sock.emit(WS_EVENTS.TYPING, { conversationId, isTyping: false });
      }
    },
    [conversationId, refs]
  );

  return { sendMessage, sendVoiceMessage, notifyTyping };
}
