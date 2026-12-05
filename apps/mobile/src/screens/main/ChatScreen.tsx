// design: tokens-only
/**
 * BeSync Chats
 * New matches, then the chats waiting for you ("Your turn · n of 6"), then theirs, then the
 * closed ones (read-only, last). Quiet chats offer Reply / Close kindly. FlashList v2.
 */

import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getOtherParticipant, type Conversation } from '../../api/chat';
import { useAuth } from '../../contexts/AuthContext';
import { t } from '../../i18n';
import { useYourTurn } from '../../hooks/useYourTurn';
import { RootStackParamList } from '../../navigation/types';
import { Text, useTheme } from '../../design';
import { ChatListEmpty, ChatListError } from '../../features/chat/ChatListStates';
import { CloseKindlySheet } from '../../features/chat/CloseKindlySheet';
import { ChatSearchField } from '../../features/chat/ChatSearchField';
import { ConversationRow } from '../../features/chat/ConversationRow';
import { NewMatchesRow } from '../../features/chat/NewMatchesRow';
import { OlderChatsToggle } from '../../features/chat/OlderChatsToggle';
import { YourTurnHeader } from '../../features/chat/YourTurnHeader';
import { buildChatItems, normalizeSearch, type ChatListItem } from '../../features/chat/sectionConversations';
import { useChatList } from '../../features/chat/useChatList';

export const ChatScreen: React.FC = () => {
  const { user } = useAuth();
  const me = user?.id;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { colors, space } = useTheme();
  const yourTurn = useYourTurn();
  const {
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
  } = useChatList(yourTurn.refresh);
  const [query, setQuery] = useState('');
  const [olderExpanded, setOlderExpanded] = useState(false);

  const goToDiscover = useCallback(() => navigation.navigate('Main', { screen: 'Discover' }), [navigation]);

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

  const body = () => {
    if (isLoading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('chat.list.loading')} />
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.center}>
          <ChatListError offline={offline} error={error} onRetry={() => void loadConversations()} />
        </View>
      );
    }
    return (
      <FlashList
        data={items}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        renderItem={renderItem}
        extraData={`${yourTurn.count}/${yourTurn.cap}`}
        refreshing={isRefreshing}
        onRefresh={handleRefresh}
        ListEmptyComponent={<ChatListEmpty query={query} searching={searching} onGoToDiscover={goToDiscover} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: space.xl }}
      />
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs }}>
        <Text variant="title1" accessibilityRole="header">
          {t('tabs.chat.label')}
        </Text>
      </View>
      {conversations.length > 0 ? <ChatSearchField value={query} onChange={setQuery} /> : null}
      {body()}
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
