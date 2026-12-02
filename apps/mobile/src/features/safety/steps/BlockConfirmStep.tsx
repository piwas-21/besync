// design: tokens-only
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme, type IconName } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { SafetyLink } from './SafetyLink';

const CONSEQUENCES: readonly { icon: IconName; text: TranslationKey }[] = [
  { icon: 'hidden', text: 'safety.blockConfirm.hidden' },
  { icon: 'chat', text: 'safety.blockConfirm.chat' },
  { icon: 'info', text: 'safety.blockConfirm.notTold' },
  { icon: 'unlock', text: 'safety.blockConfirm.unblock' },
];

/** What blocking does, one line each, and a way to report instead. Block and Cancel are in the sheet footer. */
export function BlockConfirmStep({ name, onReportInstead, busy }: Readonly<{ name: string; onReportInstead: () => void; busy: boolean }>) {
  const { space, colors } = useTheme();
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
      <View
        style={{
          marginTop: space.xs,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
          paddingTop: space.xs,
        }}
      >
        <SafetyLink
          icon="flag"
          label={t('safety.blockConfirm.reportInstead', { name })}
          onPress={onReportInstead}
          disabled={busy}
        />
      </View>
    </View>
  );
}
