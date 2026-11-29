/**
 * What never needs a pass. Trust and safety are not for sale: verification, safety tools,
 * messaging, likes with notes and date planning stay free for everyone.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Icon, Text, useTheme, type IconName } from '../../design';
import { t, type TranslationKey } from '../../i18n';

export const FREE_FOREVER: readonly { key: TranslationKey; icon: IconName }[] = [
  { key: 'premium.free.verification', icon: 'check-circle' },
  { key: 'premium.free.safety', icon: 'shield' },
  { key: 'premium.free.messaging', icon: 'message-circle' },
  { key: 'premium.free.likes', icon: 'heart' },
  { key: 'premium.free.dates', icon: 'calendar' },
];

export function FreeForeverList() {
  const { space } = useTheme();
  return (
    <Card tone="trust" style={{ marginTop: space.xl }} testID="free-forever">
      <Text variant="headline" color="onTrustSoft" accessibilityRole="header">
        {t('premium.free.title')}
      </Text>
      <View accessibilityRole="list" style={{ marginTop: space.sm, gap: space.xs }}>
        {FREE_FOREVER.map((item) => (
          <View key={item.key} style={[styles.row, { gap: space.sm }]}>
            <Icon name={item.icon} size={18} color="onTrustSoft" />
            <Text variant="callout" color="onTrustSoft" style={styles.text}>
              {t(item.key)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1 },
});
