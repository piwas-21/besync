import React from 'react';
import { View } from 'react-native';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { SharedChip } from './whyYouTwo';

interface Props {
  chips: readonly SharedChip[];
}

/** "You both…" directly under the hero: up to three shared items as chips. Renders nothing without any. */
export function SharedStrip({ chips }: Props) {
  const { colors, radius, space } = useTheme();
  if (chips.length === 0) return null;
  return (
    <View testID="shared-strip" style={{ marginBottom: space.lg }}>
      <Text variant="label" color="onTrustSoft" accessibilityRole="header" style={{ marginBottom: space.xs }}>
        {t('discover.strip.title')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {chips.map((chip) => (
          <View
            key={chip.key}
            testID="shared-chip"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              maxWidth: '100%',
              backgroundColor: colors.trustSoft,
              borderRadius: radius.full,
              paddingHorizontal: space.sm,
              paddingVertical: space.xxs,
              marginRight: space.xs,
              marginBottom: space.xs,
            }}
          >
            {chip.emoji ? (
              <Text
                variant="callout"
                importantForAccessibility="no"
                accessibilityElementsHidden
                style={{ marginRight: space.xxs }}
              >
                {chip.emoji}
              </Text>
            ) : null}
            <Text variant="callout" color="onTrustSoft" style={{ flexShrink: 1 }}>
              {chip.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
