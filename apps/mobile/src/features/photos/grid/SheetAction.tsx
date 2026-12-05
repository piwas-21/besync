import React from 'react';
import { Icon, PressableScale, Text, useTheme, type IconName } from '../../../design';

interface Props {
  label: string;
  icon: IconName;
  onPress: () => void;
  /** Quiet destructive: danger-coloured text, no fill. */
  destructive?: boolean;
}

/** One full-width row of a sheet: icon, label, at least 44pt tall. */
export function SheetAction({ label, icon, onPress, destructive = false }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 52,
        gap: space.sm,
      }}
    >
      <Icon name={icon} size={20} color={destructive ? 'danger' : 'text'} />
      <Text variant="body" color={destructive ? 'danger' : 'text'} style={{ flex: 1 }}>
        {label}
      </Text>
    </PressableScale>
  );
}
