// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme, type IconName } from '../../../design';
import { minTouchTarget } from '../../../design/tokens/layout';

const CIRCLE = 40;

interface Props {
  icon: IconName;
  label: string;
  body: string;
  hint: string;
  onPress: () => void;
  /** Only Block is `danger`: its colour is never the only signal (it also has an icon and the word). */
  tone?: 'neutral' | 'danger';
  testID?: string;
}

/** A menu row: icon in a soft circle, label, one wrapped line of what happens, chevron. */
export function SafetyRow({ icon, label, body, hint, onPress, tone = 'neutral', testID }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const danger = tone === 'danger';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      testID={testID}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: minTouchTarget + space.md,
        paddingVertical: space.xs,
      }}
    >
      <View
        style={{
          width: CIRCLE,
          height: CIRCLE,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: danger ? colors.dangerSoft : colors.surfaceMuted,
        }}
      >
        <Icon name={icon} size={20} color={danger ? 'danger' : 'textSecondary'} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="headline" color={danger ? 'danger' : 'text'}>
          {label}
        </Text>
        <Text variant="callout" color="textSecondary">
          {body}
        </Text>
      </View>
      <Icon name="chevronRight" size={20} color="textMuted" />
    </PressableScale>
  );
}
