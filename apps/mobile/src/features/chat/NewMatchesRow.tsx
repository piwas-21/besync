import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { getOtherParticipant, type Conversation } from '../../api/chat';
import { PressableScale, Text, useTheme } from '../../design';
import { ChatAvatar } from './ChatAvatar';

interface Props {
  conversations: Conversation[];
  me: string | undefined;
  onOpen: (conversation: Conversation) => void;
}

const AVATAR = 64;

/** New matches without a message yet: a horizontal row of faces, no last message. */
export function NewMatchesRow({ conversations, me, onOpen }: Props) {
  const { space } = useTheme();
  return (
    <View style={{ paddingTop: space.md, paddingBottom: space.sm }}>
      <Text
        variant="label"
        color="textSecondary"
        accessibilityRole="header"
        style={{ paddingHorizontal: space.lg, marginBottom: space.xs }}
      >
        {`New matches · ${conversations.length}`}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md }}
      >
        {conversations.map((conversation) => {
          const other = getOtherParticipant(conversation, me);
          return (
            <PressableScale
              key={conversation.id}
              accessibilityRole="button"
              accessibilityLabel={`New match: ${other.name}. Say hello`}
              onPress={() => onOpen(conversation)}
              style={[styles.item, { width: AVATAR + space.xs }]}
            >
              <ChatAvatar name={other.name} photoUrl={other.photoUrl} size={AVATAR} />
              <Text variant="caption" numberOfLines={1} style={{ marginTop: space.xxs }}>
                {other.name}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { alignItems: 'center' },
});
