import React from 'react';
import { View } from 'react-native';
import { Card, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { WhyReason } from './whyYouTwo';

interface Props {
  reasons: readonly WhyReason[];
}

/** "Why you two": the public things you have in common. Renders nothing when there are none. */
export function WhyYouTwoCard({ reasons }: Props) {
  const { space } = useTheme();
  if (reasons.length === 0) return null;
  return (
    <Card tone="trust" padding="md" testID="why-you-two">
      <Text variant="label" color="onTrustSoft" accessibilityRole="header">
        {t('discover.whyYouTwo.title')}
      </Text>
      {reasons.map((reason) => (
        <View key={reason.key} style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: space.xs }}>
          <View style={{ marginTop: space.xxs / 2 }}>
            <Icon name="check-circle" size={18} color="onTrustSoft" />
          </View>
          <Text variant="callout" color="onTrustSoft" style={{ flex: 1, marginLeft: space.xs }}>
            {reason.text}
          </Text>
        </View>
      ))}
    </Card>
  );
}
