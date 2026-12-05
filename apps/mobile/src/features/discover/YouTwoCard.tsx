import React from 'react';
import { View } from 'react-native';
import { Card, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { YouTwo } from './whyYouTwo';

/**
 * "You two": the one card for what you have in common. Shared items sit on top as chips, the
 * sentences that need words (family plans, smoking, both verified) below, with no sentence repeating
 * a chip and the hero's intention left out. Renders nothing when there is nothing to say.
 */
export function YouTwoCard({ chips, lines }: Readonly<YouTwo>) {
  const { colors, radius, space } = useTheme();
  if (chips.length === 0 && lines.length === 0) return null;
  return (
    <Card tone="trust" padding="md" testID="you-two">
      <Text variant="label" color="onTrustSoft" accessibilityRole="header">
        {t('discover.youTwo.title')}
      </Text>
      {chips.length > 0 ? (
        <View testID="you-two-chips" style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space.sm }}>
          {chips.map((chip) => (
            <View
              key={chip.key}
              testID="you-two-chip"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                maxWidth: '100%',
                backgroundColor: colors.surface,
                borderColor: colors.trust,
                borderWidth: 1,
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
      ) : null}
      {lines.map((reason) => (
        <View
          key={reason.key}
          testID="you-two-reason"
          style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: space.xs }}
        >
          <View style={{ marginTop: space.xxs / 2 }}>
            <Icon name="checkCircle" size={20} color="onTrustSoft" />
          </View>
          <Text variant="callout" color="onTrustSoft" style={{ flex: 1, marginLeft: space.xs }}>
            {reason.text}
          </Text>
        </View>
      ))}
    </Card>
  );
}
