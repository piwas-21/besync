import React from 'react';
import { StyleSheet, View } from 'react-native';
import { getOtherParticipant, type Conversation } from '../../api/chat';
import { Badge, PressableScale, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { minTouchTarget } from '../../design/tokens/layout';
import { ChatAvatar } from './ChatAvatar';
import { QuietActions } from './QuietActions';
import { formatListTime, type ConversationSection } from './sectionConversations';
import { systemMessageCopy } from './systemCopy';

interface Props {
  conversation: Conversation;
  me: string | undefined;
  section: ConversationSection;
  quiet: boolean;
  onOpen: (conversation: Conversation) => void;
  onCloseKindly: (conversation: Conversation) => void;
}

function previewOf(conversation: Conversation, me: string | undefined, otherName: string): string {
  const last = conversation.lastMessage;
  if (!last) return t('chat.row.noMessages');
  const system = systemMessageCopy(last, last.senderId === me, otherName);
  if (system) return system.title;
  const text = last.isVoiceNote ? t('chat.voice.label') : last.content;
  return last.senderId === me ? t('chat.row.you', { text }) : text;
}

export function ConversationRow({ conversation, me, section, quiet, onOpen, onCloseKindly }: Readonly<Props>) {
  const { colors, space } = useTheme();
  const other = getOtherParticipant(conversation, me);
  const closed = section === 'closed';
  const preview = previewOf(conversation, me, other.name);
  const time = conversation.lastMessageAt ?? conversation.lastMessage?.createdAt;
  const unread = !closed && conversation.unreadCount > 0;
  const turnStatus = section === 'yourTurn' ? t('chat.row.statusYourTurn') : t('chat.row.statusTheirTurn');
  const status = closed ? t('chat.row.statusClosed') : turnStatus;
  const label = [
    other.name,
    status,
    unread ? t('chat.row.unread', { count: conversation.unreadCount }) : null,
    preview,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <View
      style={[
        styles.wrap,
        { paddingHorizontal: space.lg, paddingVertical: space.sm, borderBottomColor: colors.border },
      ]}
    >
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={closed ? t('chat.row.hintClosed') : t('chat.row.hintOpen')}
        onPress={() => onOpen(conversation)}
        style={styles.row}
        testID={`conversation-${conversation.id}`}
      >
        <ChatAvatar name={other.name} photoUrl={other.photoUrl} size={AVATAR} dimmed={closed} />
        <View style={[styles.body, { marginLeft: space.sm }]}>
          <View style={styles.titleRow}>
            <Text variant="headline" color={closed ? 'textSecondary' : 'text'} numberOfLines={1} style={[styles.name, { marginRight: space.xs }]}>
              {other.name}
            </Text>
            {time ? (
              <Text variant="caption" color="textMuted">
                {formatListTime(time)}
              </Text>
            ) : null}
          </View>
          <View style={styles.titleRow}>
            <Text
              variant="callout"
              color={unread ? 'text' : 'textSecondary'}
              numberOfLines={1}
              style={styles.name}
            >
              {preview}
            </Text>
            {unread ? (
              <View
                style={[styles.dot, { backgroundColor: colors.primary, marginLeft: space.xs }]}
              />
            ) : null}
          </View>
          {closed ? (
            <View style={{ marginTop: space.xxs }}>
              <Badge label={t('chat.row.badgeClosed')} />
            </View>
          ) : null}
        </View>
      </PressableScale>
      {quiet && !closed ? (
        <View style={{ marginLeft: AVATAR + space.sm }}>
          <QuietActions
            name={other.name}
            onReply={section === 'yourTurn' ? () => onOpen(conversation) : undefined}
            onCloseKindly={() => onCloseKindly(conversation)}
          />
        </View>
      ) : null}
    </View>
  );
}

const DOT = 10;
const AVATAR = 52;

const styles = StyleSheet.create({
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget },
  body: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { flex: 1 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
});
