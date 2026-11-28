// design: tokens-only
/**
 * MessageBubble - a single chat message with read state and fade countdown.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Message } from '../../api';
import { Text, useTheme } from '../../design';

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

const pad = (n: number): string => String(n).padStart(2, '0');

export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isMine }) => {
  const { colors, space, radius } = useTheme();
  const created = new Date(message.createdAt);
  const time = Number.isNaN(created.getTime()) ? '' : `${pad(created.getHours())}:${pad(created.getMinutes())}`;
  const left = formatTimeLeft(message.expiresAt);
  const meta = `${time}${left ? ` · ${left}` : ''}${isMine ? (message.isRead ? ' · Read' : ' · Sent') : ''}`;

  return (
    <View
      style={[
        styles.row,
        { paddingHorizontal: space.md, marginVertical: space.xxs / 2 },
        isMine ? styles.rowMine : styles.rowTheirs,
      ]}
    >
      <View
        style={[
          styles.bubble,
          {
            borderRadius: radius.md,
            paddingHorizontal: space.md,
            paddingVertical: space.xs,
            backgroundColor: isMine ? colors.primary : colors.surface,
            borderColor: isMine ? colors.primary : colors.border,
          },
          isMine ? { borderBottomRightRadius: space.xxs } : { borderBottomLeftRadius: space.xxs },
        ]}
      >
        <Text variant="body" color={isMine ? 'onPrimary' : 'text'}>
          {message.content}
        </Text>
        <Text
          variant="caption"
          color={isMine ? 'onPrimary' : 'textMuted'}
          style={[styles.meta, { marginTop: space.xxs / 2 }]}
        >
          {meta}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  rowMine: { justifyContent: 'flex-end' },
  rowTheirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '80%', borderWidth: 1 },
  meta: { alignSelf: 'flex-end' },
});
