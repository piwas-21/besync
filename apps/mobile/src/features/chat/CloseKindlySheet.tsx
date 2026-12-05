import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { CLOSE_MESSAGE_KEYS, type CloseMessageKey } from '../../api/chat';
import { Button, Card, Chip, Sheet, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { closeMessageLabel, closeMessageText } from './systemCopy';

interface Props {
  visible: boolean;
  name: string;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (key: CloseMessageKey) => void;
}

/** Ends a chat with one of three fixed, kind goodbyes. The chat stays readable for both. */
export function CloseKindlySheet({ visible, name, busy = false, error, onClose, onConfirm }: Readonly<Props>) {
  const { space } = useTheme();
  const [selected, setSelected] = useState<CloseMessageKey>(CLOSE_MESSAGE_KEYS[0].key);

  useEffect(() => {
    if (visible) setSelected(CLOSE_MESSAGE_KEYS[0].key);
  }, [visible]);

  const message = closeMessageText(selected);

  return (
    <Sheet visible={visible} onClose={onClose} title={t('chat.close.title')} testID="close-kindly-sheet">
      <Text variant="body" color="textSecondary">
        {t('chat.close.body', { name })}
      </Text>
      <View style={{ marginTop: space.md, gap: space.xs }}>
        {CLOSE_MESSAGE_KEYS.map((option) => (
          <Chip
            key={option.key}
            label={closeMessageLabel(option.key)}
            selected={option.key === selected}
            onPress={() => setSelected(option.key)}
          />
        ))}
      </View>
      <Card style={{ marginTop: space.md }}>
        <Text variant="caption" color="textMuted">
          {t('chat.close.willRead', { name })}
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
        label={t('chat.close.title')}
        onPress={() => onConfirm(selected)}
        loading={busy}
        style={{ marginTop: space.lg }}
        accessibilityLabel={t('chat.close.a11y', { name })}
      />
      <Button label={t('chat.close.keep')} variant="quiet" size="sm" onPress={onClose} style={{ marginTop: space.xs }} />
    </Sheet>
  );
}
