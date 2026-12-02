// design: tokens-only
/**
 * BeSync Intention Badge Component
 *
 * Pill showing a user's dating intention, on the design tokens (one calm colour for every
 * intention: the words carry the meaning, not a rainbow).
 *
 * @module Components
 */

import React from 'react';
import { View } from 'react-native';
import { INTENTION_CONFIG, type DatingMode } from '../constants/intentionBadge';
import { Text, useTheme } from '../design';
import { t } from '../i18n';

interface IntentionBadgeProps {
  mode: string;
  size?: 'sm' | 'md';
}

export const IntentionBadge: React.FC<IntentionBadgeProps> = ({ mode, size = 'sm' }) => {
  const { colors, radius, space } = useTheme();
  const config = INTENTION_CONFIG[mode as DatingMode];
  if (!config) return null;

  const datingMode = mode as DatingMode;
  const label = size === 'md' ? t(`onboarding.intention.${datingMode}.label`) : t(`editProfile.intention.${datingMode}`);

  return (
    <View
      accessible
      accessibilityLabel={t('intention.badgeA11y', { label: t(`onboarding.intention.${datingMode}.label`) })}
      style={{
        alignSelf: 'flex-start',
        backgroundColor: colors.primarySoft,
        borderRadius: radius.full,
        paddingHorizontal: size === 'md' ? space.md : space.sm,
        paddingVertical: space.xxs,
      }}
    >
      <Text variant={size === 'md' ? 'callout' : 'label'} color="onPrimarySoft">
        {label}
      </Text>
    </View>
  );
};
