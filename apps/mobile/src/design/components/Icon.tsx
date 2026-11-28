import React from 'react';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../ThemeContext';
import type { ColorRole } from '../tokens/colors';

export type IconName = React.ComponentProps<typeof Feather>['name'];

interface Props {
  name: IconName;
  size?: number;
  color?: ColorRole;
  label?: string;
}

export function Icon({ name, size = 20, color = 'text', label }: Props) {
  const { colors } = useTheme();
  return (
    <Feather
      name={name}
      size={size}
      color={colors[color]}
      accessible={label !== undefined}
      accessibilityLabel={label}
      accessibilityElementsHidden={label === undefined}
      importantForAccessibility={label === undefined ? 'no-hide-descendants' : 'auto'}
    />
  );
}
