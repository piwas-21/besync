/**
 * The data behind the Chats screen: the conversation list (loaded on focus, pull to refresh, offline
 * aware) and the "Close kindly" flow. The screen only renders.
 */
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { chatApi, type CloseMessageKey, type Conversation } from '../../api/chat';
import { t } from '../../i18n';
import { errorMessage, isNetworkError, statusOf } from './chatListErrors';
import { rememberConversations } from './conversationStore';
import { markClosed } from './sectionConversations';

/** `refreshYourTurn` re-reads the "Your turn" count after a refresh or a close. */
export function useChatList(refreshYourTurn: () => Promise<void>) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // No response at all means the request never reached the server: show the offline wording.
  const [offline, setOffline] = useState(false);
  const [closing, setClosing] = useState<Conversation | null>(null);
  const [closeBusy, setCloseBusy] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const applyList = useCallback((list: Conversation[]) => {
    rememberConversations(list);
    setConversations(list);
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      setError(null);
      setOffline(false);
      applyList(await chatApi.getConversations());
    } catch (err) {
      setOffline(isNetworkError(err));
      setError(errorMessage(err, t('chat.list.loadFailed')));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [applyList]);

  // Refetch whenever the list regains focus, so a chat blocked, reported or closed from the
  // thread screen updates on return.
  useFocusEffect(
    useCallback(() => {
      void loadConversations();
    }, [loadConversations])
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    void loadConversations();
    void refreshYourTurn();
  };

  const startClose = useCallback((conversation: Conversation) => {
    setCloseError(null);
    setClosing(conversation);
  }, []);

  const confirmClose = async (key: CloseMessageKey) => {
    if (!closing || closeBusy) return;
    const target = closing;
    setCloseBusy(true);
    setCloseError(null);
    try {
      await chatApi.closeConversation(target.id, key);
      applyList(markClosed(conversations, target.id));
      setClosing(null);
      void refreshYourTurn();
    } catch (err) {
      if (statusOf(err) === 404) {
        // Already closed (maybe by them): show the truth.
        setClosing(null);
        void loadConversations();
      } else {
        setCloseError(errorMessage(err, t('chat.close.failed')));
      }
    } finally {
      setCloseBusy(false);
    }
  };

  return {
    conversations,
    isLoading,
    isRefreshing,
    error,
    offline,
    closing,
    setClosing,
    closeBusy,
    closeError,
    loadConversations,
    handleRefresh,
    startClose,
    confirmClose,
  };
}
