import React from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../design';

interface Props {
  visible: boolean;
  /** How many conversations are waiting on you, and the most you can have at once. */
  count: number;
  cap: number;
  onClose: () => void;
  onOpenChats: () => void;
}

/** A kind stop: answer the people already waiting before starting new conversations. */
export function YourTurnLimitSheet({ visible, count, cap, onClose, onOpenChats }: Props) {
  const { space } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title="People are waiting for you" testID="your-turn-limit-sheet">
      <Text variant="headline" accessibilityLiveRegion="polite">
        {count} of {cap} chats are waiting for your reply
      </Text>
      <Text variant="body" color="textSecondary" style={{ marginTop: space.xs }}>
        To keep conversations kind and real, you can have only a few waiting on you at a time. Answer one, or close
        one kindly, and then you can reach out to someone new.
      </Text>
      <View style={{ marginTop: space.xl }}>
        <Button label="Go to chats" onPress={onOpenChats} />
      </View>
      <View style={{ marginTop: space.xs, alignItems: 'center' }}>
        <Button label="Not now" variant="quiet" size="sm" onPress={onClose} />
      </View>
    </Sheet>
  );
}
