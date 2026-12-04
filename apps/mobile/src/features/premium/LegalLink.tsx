// design: tokens-only
import React from 'react';
import { StyleSheet } from 'react-native';
import { PressableScale, Text, useTheme } from '../../design';
import { t, type TranslationKey } from '../../i18n';

type LegalLinkProps = Readonly<{ label: TranslationKey; onPress: () => void }>;

export function LegalLink({ label, onPress }: LegalLinkProps) {
  const { space } = useTheme();
  return (
    <PressableScale accessibilityRole="link" accessibilityLabel={t(label)} onPress={onPress} style={{ padding: space.xs }}>
      <Text variant="caption" color="primary" style={styles.underline}>
        {t(label)}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  underline: { textDecorationLine: 'underline' },
});
