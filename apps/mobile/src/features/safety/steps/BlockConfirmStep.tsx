// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme, type IconName } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';

const CONSEQUENCES: readonly { icon: IconName; text: TranslationKey }[] = [
  { icon: 'hidden', text: 'safety.blockConfirm.hidden' },
  { icon: 'chat', text: 'safety.blockConfirm.chat' },
  { icon: 'info', text: 'safety.blockConfirm.notTold' },
  { icon: 'unlock', text: 'safety.blockConfirm.unblock' },
];

/** What blocking does, one line each. The buttons are in the sheet footer. */
export function BlockConfirmStep({ name }: { name: string }) {
  const { space } = useTheme();
  return (
    <View testID="safety-block-confirm" style={{ gap: space.sm }}>
      {CONSEQUENCES.map((line) => (
        <View key={line.text} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
          <Icon name={line.icon} size={20} color="textSecondary" />
          <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
            {t(line.text, { name })}
          </Text>
        </View>
      ))}
    </View>
  );
}
