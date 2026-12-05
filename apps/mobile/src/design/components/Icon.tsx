import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../ThemeContext';
import type { ColorRole } from '../tokens/colors';
import { ICONS, type IconName } from '../icons';

export type { IconName };
export type IconWeight = 'regular' | 'fill' | 'duotone';

interface Props {
  name: IconName;
  /** Prefer the 16/20/24 scale. */
  size?: number;
  color?: ColorRole;
  /** regular for idle, fill for selected or active, duotone for empty states. */
  weight?: IconWeight;
  /** Decorative (hidden from screen readers) unless a label is given. */
  label?: string;
}

export function Icon({ name, size = 20, color = 'text', weight = 'regular', label }: Readonly<Props>) {
  const { colors } = useTheme();
  const Glyph = ICONS[name];
  return (
    <View
      testID={`icon-${name}`}
      style={{ width: size, height: size }}
      accessible={label !== undefined}
      accessibilityLabel={label}
      accessibilityElementsHidden={label === undefined}
      importantForAccessibility={label === undefined ? 'no-hide-descendants' : 'auto'}
    >
      <Glyph size={size} color={colors[color]} weight={weight} />
    </View>
  );
}
