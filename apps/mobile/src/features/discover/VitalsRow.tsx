import React from 'react';
import { ScrollView, View } from 'react-native';
import { Icon, Text, minTouchTarget, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import type { Vital } from './vitalsModel';

interface Props {
  name: string;
  vitals: readonly Vital[];
}

/**
 * The facts in one glance, right under the hero: one horizontally scrolling row of a literal
 * icon plus a short value. The row is a list for screen readers and each item reads as one thing
 * ("Height, 1 metre 78"). Nothing to show means no row.
 */
export function VitalsRow({ name, vitals }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  if (vitals.length === 0) return null;
  return (
    <ScrollView
      testID="vitals-row"
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="list"
      accessibilityLabel={t('discover.vitals.a11y', { name })}
      contentContainerStyle={{ paddingHorizontal: screenGutter, paddingTop: space.md, paddingBottom: space.xs }}
    >
      {vitals.map((vital, index) => (
        <View
          key={vital.key}
          testID="vital"
          accessible
          accessibilityLabel={vital.a11y}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: minTouchTarget,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: radius.full,
            paddingHorizontal: space.md,
            marginRight: index === vitals.length - 1 ? 0 : space.xs,
          }}
        >
          <Icon name={vital.icon} size={20} color="textSecondary" />
          <Text variant="callout" style={{ marginLeft: space.xs }}>
            {vital.value}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}
