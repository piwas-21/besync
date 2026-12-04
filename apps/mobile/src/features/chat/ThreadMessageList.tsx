// design: tokens-only
/** The thread body: the loading spinner, or the inverted message list with footer and empty state. */
import React from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import type { OpeningContext } from '../../api/discover';
import type { Message } from '../../api/chat';
import { MessageBubble } from '../../components/chat/MessageBubble';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { OpeningContextCard } from './OpeningContextCard';
import { SystemMessage } from './SystemMessage';
import { isUnknownThreadName } from './threadName';

type ThreadMessageListProps = Readonly<{
  messages: Message[];
  me: string | undefined;
  otherName: string;
  openingContext: OpeningContext | null | undefined;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
}>;

export function ThreadMessageList({
  messages,
  me,
  otherName,
  openingContext,
  isLoading,
  isLoadingMore,
  hasMore,
  onLoadMore,
}: ThreadMessageListProps) {
  const { colors, space } = useTheme();

  const renderItem = ({ item }: { item: Message }) =>
    item.systemKey ? (
      <SystemMessage message={item} mine={item.senderId === me} otherName={otherName} />
    ) : (
      <MessageBubble message={item} isMine={item.senderId === me} />
    );

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('chat.thread.loading')} />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.list}
      data={messages}
      inverted
      keyExtractor={(m) => m.id}
      renderItem={renderItem}
      onEndReached={onLoadMore}
      onEndReachedThreshold={0.4}
      contentContainerStyle={{ paddingVertical: space.xs }}
      ListFooterComponent={
        <View>
          {isLoadingMore ? <ActivityIndicator color={colors.primary} style={{ paddingVertical: space.md }} /> : null}
          {!hasMore && messages.length > 0 && openingContext ? (
            <OpeningContextCard context={openingContext} me={me} otherName={otherName} />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        <View style={[styles.emptyInverted, { padding: space.xl }]}>
          {openingContext ? <OpeningContextCard context={openingContext} me={me} otherName={otherName} /> : null}
          <Text variant="body" color="textSecondary">
            {isUnknownThreadName(otherName) ? t('chat.thread.sayHiNeutral') : t('chat.thread.sayHi', { name: otherName })}
          </Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { flex: 1 },
  emptyInverted: { alignItems: 'center', transform: [{ scaleY: -1 }] },
});
