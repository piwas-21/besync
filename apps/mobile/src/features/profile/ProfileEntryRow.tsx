import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme, type IconName } from '../../design';

/** Every menu row is this tall (56pt), so the groups read as one rhythm. */
export const ROW_HEIGHT = 56;
const TILE = 36;

interface Props {
  icon: IconName;
  label: string;
  /** Spoken as the hint; not shown, so the rows stay one line each. */
  hint: string;
  onPress: () => void;
  /** A hairline above the row (every row but the first of its group). */
  divider?: boolean;
}

/** One entry on the profile menu: an icon in a soft tile, one label and a chevron. */
export function ProfileEntryRow({ icon, label, hint, onPress, divider = false }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: ROW_HEIGHT,
        paddingHorizontal: space.md,
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <View
        style={{
          width: TILE,
          height: TILE,
          borderRadius: radius.sm,
          backgroundColor: colors.surfaceMuted,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: space.sm,
        }}
      >
        <Icon name={icon} size={20} />
      </View>
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
      <Icon name="chevronRight" size={20} color="textMuted" />
    </PressableScale>
  );
}
