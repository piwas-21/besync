// design: tokens-only
/**
 * BeSync Chats
 * New matches, then the chats waiting for you ("Your turn · n of 6"), then theirs, then the
 * closed ones (read-only, last). Quiet chats offer Reply / Close kindly. FlashList v2.
 */

import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { chatApi, getOtherParticipant, type CloseMessageKey, type Conversation } from '../../api/chat';
import { useAuth } from '../../contexts/AuthContext';
import { t } from '../../i18n';
import { useNotifications } from '../../hooks/useNotifications';
import { useYourTurn } from '../../hooks/useYourTurn';
import { RootStackParamList } from '../../navigation/types';
import { Button, EmptyState, Text, useTheme } from '../../design';
import { GenericIllustration, NoChatsIllustration, OfflineIllustration } from '../../design/illustrations';
import { CloseKindlySheet } from '../../features/chat/CloseKindlySheet';
import { ChatSearchField } from '../../features/chat/ChatSearchField';
import { ConversationRow } from '../../features/chat/ConversationRow';
import { NewMatchesRow } from '../../features/chat/NewMatchesRow';
import { OlderChatsToggle } from '../../features/chat/OlderChatsToggle';
import { YourTurnHeader } from '../../features/chat/YourTurnHeader';
import { rememberConversations } from '../../features/chat/conversationStore';
import {
  buildChatItems,
  markClosed,
  normalizeSearch,
  type ChatListItem,
} from '../../features/chat/sectionConversations';

const errorMessage = (err: unknown, fallback: string): string => {
  const data = (err as { response?: { data?: { message?: unknown } } } | null)?.response?.data;
  return typeof data?.message === 'string' ? data.message : fallback;
};

/** Only an axios request that got no reply (and was not cancelled) counts as offline. */
const isNetworkError = (err: unknown): boolean => {
  const e = err as { isAxiosError?: unknown; response?: unknown; code?: unknown } | null;
  return !!e && e.isAxiosError === true && e.response == null && e.code !== 'ERR_CANCELED';
};

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } } | null)?.response?.status;

export const ChatScreen: React.FC = () => {
  const { user } = useAuth();
  const me = user?.id;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { colors, space } = useTheme();
  const yourTurn = useYourTurn();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // No response at all means the request never reached the server: show the offline wording.
  const [offline, setOffline] = useState(false);
  const [closing, setClosing] = useState<Conversation | null>(null);
  const [closeBusy, setCloseBusy] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [olderExpanded, setOlderExpanded] = useState(false);

  const goToDiscover = useCallback(() => navigation.navigate('Main', { screen: 'Discover' }), [navigation]);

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

  // Ask for push permission here, in context (matches and messages live in this tab),
  // once, never at app start. A no-op if already answered, unsupported, or asked before.
  const { askInContext } = useNotifications();
  useFocusEffect(
    useCallback(() => {
      void askInContext();
    }, [askInContext])
  );

  const handleRefresh = () => {
    setIsRefreshing(true);
    void loadConversations();
    void yourTurn.refresh();
  };

  const openThread = useCallback(
    (conversation: Conversation) => {
      const other = getOtherParticipant(conversation, me);
      navigation.navigate('ChatThread', {
        conversationId: conversation.id,
        otherUserId: other.id,
        otherUserName: other.name,
        otherUserPhotoUrl: other.photoUrl,
      });
    },
    [me, navigation]
  );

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
      void yourTurn.refresh();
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

  const items = useMemo(
    () => buildChatItems(conversations, { query, me, olderExpanded }),
    [conversations, query, me, olderExpanded]
  );
  const searching = normalizeSearch(query) !== '';

  const renderItem = ({ item }: { item: ChatListItem }) => {
    switch (item.type) {
      case 'newMatches':
        return <NewMatchesRow conversations={item.conversations} me={me} onOpen={openThread} />;
      case 'olderToggle':
        return (
          <OlderChatsToggle
            count={item.count}
            expanded={item.expanded}
            onToggle={() => setOlderExpanded((open) => !open)}
          />
        );
      case 'yourTurnHeader':
        return <YourTurnHeader count={yourTurn.count} cap={yourTurn.cap} />;
      case 'header':
        return (
          <Text
            variant="label"
            color="textSecondary"
            accessibilityRole="header"
            style={{ paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.xs }}
          >
            {item.title}
          </Text>
        );
      default:
        return (
          <ConversationRow
            conversation={item.conversation}
            me={me}
            section={item.section}
            quiet={item.quiet}
            onOpen={openThread}
            onCloseKindly={startClose}
          />
        );
    }
  };

  const closingName = closing ? getOtherParticipant(closing, me).name : '';

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs }}>
        <Text variant="title1" accessibilityRole="header">
          {t('tabs.chat.label')}
        </Text>
      </View>
      {conversations.length > 0 ? <ChatSearchField value={query} onChange={setQuery} /> : null}
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('chat.list.loading')} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <EmptyState
            illustration={offline ? <OfflineIllustration /> : <GenericIllustration />}
            title={offline ? t('common.offline.title') : t('common.somethingWrong')}
            body={offline ? t('common.offline.body') : error}
            primaryAction={{ label: t('common.retry'), onPress: () => void loadConversations() }}
          />
        </View>
      ) : (
        <FlashList
          data={items}
          keyExtractor={(item) => item.key}
          getItemType={(item) => item.type}
          renderItem={renderItem}
          extraData={`${yourTurn.count}/${yourTurn.cap}`}
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          ListEmptyComponent={
            searching ? (
              <EmptyState
                title={t('chat.list.searchEmptyTitle')}
                body={t('chat.list.searchEmptyBody', { query: query.trim() })}
              />
            ) : (
              <EmptyState
                illustration={<NoChatsIllustration />}
                title={t('chat.list.emptyTitle')}
                body={t('chat.list.emptyBody')}
                primaryAction={{ label: t('common.goToDiscover'), onPress: goToDiscover }}
              />
            )
          }
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: space.xl }}
        />
      )}
      <CloseKindlySheet
        visible={!!closing}
        name={closingName}
        busy={closeBusy}
        error={closeError}
        onClose={() => setClosing(null)}
        onConfirm={(key) => void confirmClose(key)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
