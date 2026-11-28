import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { CLOSE_MESSAGE_KEYS, type CloseMessageKey } from '../../api/chat';
import { Button, Card, Chip, Sheet, Text, useTheme } from '../../design';

interface Props {
  visible: boolean;
  name: string;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (key: CloseMessageKey) => void;
}

/** Ends a chat with one of three fixed, kind goodbyes. The chat stays readable for both. */
export function CloseKindlySheet({ visible, name, busy = false, error, onClose, onConfirm }: Props) {
  const { space } = useTheme();
  const [selected, setSelected] = useState<CloseMessageKey>(CLOSE_MESSAGE_KEYS[0].key);

  useEffect(() => {
    if (visible) setSelected(CLOSE_MESSAGE_KEYS[0].key);
  }, [visible]);

  const message = CLOSE_MESSAGE_KEYS.find((k) => k.key === selected)?.message ?? '';

  return (
    <Sheet visible={visible} onClose={onClose} title="Close kindly" testID="close-kindly-sheet">
      <Text variant="body" color="textSecondary">
        {`${name} gets a short, kind goodbye and the chat turns read-only for both of you.`}
      </Text>
      <View style={{ marginTop: space.md, gap: space.xs }}>
        {CLOSE_MESSAGE_KEYS.map((option) => (
          <Chip
            key={option.key}
            label={option.label}
            selected={option.key === selected}
            onPress={() => setSelected(option.key)}
          />
        ))}
      </View>
      <Card style={{ marginTop: space.md }}>
        <Text variant="caption" color="textMuted">
          {`What ${name} will read`}
        </Text>
        <Text variant="body" style={{ marginTop: space.xxs }}>
          {message}
        </Text>
      </Card>
      {error ? (
        <Text variant="callout" color="danger" accessibilityRole="alert" style={{ marginTop: space.sm }}>
          {error}
        </Text>
      ) : null}
      <Button
        label="Close kindly"
        onPress={() => onConfirm(selected)}
        loading={busy}
        style={{ marginTop: space.lg }}
        accessibilityLabel={`Close the chat with ${name} kindly`}
      />
      <Button label="Keep chatting" variant="quiet" size="sm" onPress={onClose} style={{ marginTop: space.xs }} />
    </Sheet>
  );
}
