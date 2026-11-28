import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from '../../design';

interface Props {
  name: string;
  /** Only when it is your turn; on their turn a quiet chat offers just Close kindly. */
  onReply?: () => void;
  onCloseKindly: () => void;
}

/** Under a quiet chat: pick it up again, or end it kindly instead of going silent. */
export function QuietActions({ name, onReply, onCloseKindly }: Props) {
  const { space } = useTheme();
  return (
    <View style={{ marginTop: space.xs }}>
      <Text variant="caption" color="textSecondary">
        It has been quiet for a while.
      </Text>
      <View style={[styles.row, { marginTop: space.xs, gap: space.xs }]}>
        {onReply ? (
          <Button
            label="Reply"
            size="sm"
            variant="secondary"
            onPress={onReply}
            accessibilityLabel={`Reply to ${name}`}
          />
        ) : null}
        <Button
          label="Close kindly"
          size="sm"
          variant="quiet"
          onPress={onCloseKindly}
          accessibilityLabel={`Close the chat with ${name} kindly`}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});
