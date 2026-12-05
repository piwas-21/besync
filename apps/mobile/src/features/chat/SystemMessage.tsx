import React from 'react';
import { View } from 'react-native';
import type { Message } from '../../api/chat';
import { Text, useTheme } from '../../design';
import { systemMessageCopy } from './systemCopy';

interface Props {
  message: Message;
  mine: boolean;
  otherName: string;
}

/** A centred note for a keyed system message (goodbye, date proposed/confirmed/...). */
export function SystemMessage({ message, mine, otherName }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const copy = systemMessageCopy(message, mine, otherName) ?? { title: message.content };
  return (
    <View
      accessible
      accessibilityLabel={copy.body ? `${copy.title}. ${copy.body}` : copy.title}
      style={{ alignItems: 'center', marginVertical: space.xs, paddingHorizontal: space.xl }}
      testID={`system-${message.id}`}
    >
      <View
        style={{
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.md,
          paddingHorizontal: space.md,
          paddingVertical: space.xs,
          maxWidth: '100%',
        }}
      >
        <Text variant="label" color="textSecondary" style={{ textAlign: 'center' }}>
          {copy.title}
        </Text>
        {copy.body ? (
          <Text variant="callout" style={{ textAlign: 'center', marginTop: space.xxs }}>
            {copy.body}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
