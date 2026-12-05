import { useState } from 'react';
import { chatApi, type CloseMessageKey } from '../../api/chat';
import { t } from '../../i18n';
import { recallConversations, rememberConversations } from './conversationStore';
import { markClosed } from './sectionConversations';

/** State and actions of the "close kindly" sheet for one conversation. */
export function useCloseKindly(conversationId: string) {
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [closedHere, setClosedHere] = useState(false);

  /** Closed here: the thread turns read-only and the remembered list says so too. */
  const markClosedHere = () => {
    setClosedHere(true);
    setCloseOpen(false);
    rememberConversations(markClosed(recallConversations(), conversationId));
  };

  const confirmClose = async (key: CloseMessageKey) => {
    if (closeBusy) return;
    setCloseBusy(true);
    setCloseError(null);
    try {
      await chatApi.closeConversation(conversationId, key);
      markClosedHere();
    } catch (err) {
      if ((err as { response?: { status?: number } } | null)?.response?.status === 404) {
        markClosedHere(); // already closed (maybe by them)
      } else {
        setCloseError(t('chat.close.failed'));
      }
    } finally {
      setCloseBusy(false);
    }
  };

  const openCloseSheet = () => {
    setCloseError(null);
    setCloseOpen(true);
  };

  return {
    closeOpen,
    closeBusy,
    closeError,
    closedHere,
    openCloseSheet,
    dismissCloseSheet: () => setCloseOpen(false),
    confirmClose,
  };
}
