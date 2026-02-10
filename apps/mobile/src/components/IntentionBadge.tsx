/**
 * BeSync Intention Badge Component
 *
 * Visual pill badge displaying a user's dating intention.
 * Color-coded per intention type for instant visual recognition.
 *
 * @module Components
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { INTENTION_CONFIG, type DatingMode } from '../constants/intentionBadge';
import { FONT_SIZES, SPACING } from '../constants';

interface IntentionBadgeProps {
  mode: string;
  size?: 'sm' | 'md';
}

export const IntentionBadge: React.FC<IntentionBadgeProps> = ({ mode, size = 'sm' }) => {
  const config = INTENTION_CONFIG[mode as DatingMode];
  if (!config) return null;

  const isMd = size === 'md';

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: config.bgColor },
        isMd && styles.badgeMd,
      ]}
    >
      <Text style={[styles.icon, isMd && styles.iconMd]}>{config.icon}</Text>
      <Text
        style={[
          styles.label,
          { color: config.color },
          isMd && styles.labelMd,
        ]}
      >
        {isMd ? config.label : config.shortLabel}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  badgeMd: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: 16,
    gap: SPACING.xs,
  },
  icon: {
    fontSize: 12,
  },
  iconMd: {
    fontSize: 16,
  },
  label: {
    fontSize: FONT_SIZES.xs,
    fontWeight: '600',
  },
  labelMd: {
    fontSize: FONT_SIZES.sm,
    fontWeight: '700',
  },
});

export default IntentionBadge;
