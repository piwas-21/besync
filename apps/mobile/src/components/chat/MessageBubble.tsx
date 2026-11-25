/**
 * MessageBubble - a single chat message with read state and fade countdown.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import type { Message } from '../../api';

interface MessageBubbleProps {
  message: Message;
  isMine: boolean;
}

export const formatTimeLeft = (expiresAt: string, now: number = Date.now()): string | null => {
  const ms = new Date(expiresAt).getTime() - now;
  if (Number.isNaN(ms) || ms <= 0) return null;
  const hours = Math.floor(ms / 3600000);
  if (hours >= 1) return `${hours}h left`;
  return `${Math.max(1, Math.ceil(ms / 60000))}m left`;
};

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isMine }) => {
  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const left = formatTimeLeft(message.expiresAt);

  return (
    <View style={[styles.row, isMine ? styles.rowMine : styles.rowTheirs]}>
      <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
        <Text style={styles.content}>{message.content}</Text>
        <Text style={styles.meta}>
          {time}
          {left ? ` · ${left}` : ''}
          {isMine ? (message.isRead ? ' · Read' : ' · Sent') : ''}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginVertical: 2, paddingHorizontal: SPACING.md },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '80%',
    borderRadius: 16,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  bubbleMine: { backgroundColor: COLORS.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: COLORS.surface, borderBottomLeftRadius: 4 },
  content: { color: COLORS.textPrimary, fontSize: FONT_SIZES.md },
  meta: { color: COLORS.textMuted, fontSize: 10, marginTop: 2, alignSelf: 'flex-end' },
});

export default MessageBubble;
