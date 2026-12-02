// design: tokens-only
import React from 'react';
import { Icon, PressableScale, Text, useTheme, type IconName } from '../../../design';
import { minTouchTarget } from '../../../design/tokens/layout';

interface Props {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}

/**
 * A secondary way out of a step (Safety tips, Report instead): neutral text with its icon and a
 * chevron. No red and no underline, so it never competes with the step's own action.
 */
export function SafetyLink({ icon, label, onPress, disabled = false, testID }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: minTouchTarget }}
    >
      <Icon name={icon} size={20} color="textSecondary" />
      <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
        {label}
      </Text>
      <Icon name="chevronRight" size={20} color="textMuted" />
    </PressableScale>
  );
}
