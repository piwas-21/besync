import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  name: string;
  /** Only when it is your turn; on their turn a quiet chat offers just Close kindly. */
  onReply?: () => void;
  onCloseKindly: () => void;
}

/** Under a quiet chat: pick it up again, or end it kindly instead of going silent. */
export function QuietActions({ name, onReply, onCloseKindly }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <View style={{ marginTop: space.xs }}>
      <Text variant="caption" color="textSecondary">
        {t('chat.quiet.text')}
      </Text>
      <View style={[styles.row, { marginTop: space.xs, gap: space.xs }]}>
        {onReply ? (
          <Button
            label={t('chat.quiet.reply')}
            size="sm"
            variant="secondary"
            onPress={onReply}
            accessibilityLabel={t('chat.quiet.replyA11y', { name })}
          />
        ) : null}
        <Button
          label={t('chat.close.title')}
          size="sm"
          variant="quiet"
          onPress={onCloseKindly}
          accessibilityLabel={t('chat.close.a11y', { name })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});
