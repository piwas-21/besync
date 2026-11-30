// design: tokens-only
import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Icon, PressableScale, Text, minTouchTarget, useTheme, type IconName } from '../design';

export interface SettingRowProps {
  label: string;
  /** A semantic icon key from design/icons. */
  icon: IconName;
  onPress?: () => void;
  value?: boolean;
  onValueChange?: (val: boolean) => void;
  switchDisabled?: boolean;
  destructive?: boolean;
  subtitle?: string;
}

const ICON_SIZE = 20;

/**
 * A settings list row. A toggle row (value + onValueChange) is itself the
 * accessible switch: the whole row toggles and exposes the checked state, and
 * the inner native Switch is hidden from assistive tech so focus never lands
 * on a control that cannot be reached separately.
 */
export const SettingRow: React.FC<SettingRowProps> = ({
  label,
  icon,
  onPress,
  value,
  onValueChange,
  switchDisabled,
  destructive,
  subtitle,
}) => {
  const { colors, space } = useTheme();
  const isToggle = onValueChange !== undefined && value !== undefined;
  const handlePress = isToggle ? () => onValueChange(!value) : onPress;
  const disabled = isToggle ? !!switchDisabled : !onPress;
  const tone = destructive ? 'danger' : 'text';

  return (
    <PressableScale
      accessibilityRole={isToggle ? 'switch' : 'button'}
      accessibilityLabel={label}
      accessibilityState={isToggle ? { checked: value, disabled } : { disabled }}
      onPress={handlePress}
      disabled={disabled}
      style={[
        styles.row,
        {
          minHeight: minTouchTarget,
          paddingVertical: space.sm,
          paddingHorizontal: space.md,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={styles.left}>
        <View style={{ width: space.xl, alignItems: 'center', marginRight: space.sm }}>
          <Icon name={icon} size={ICON_SIZE} color={tone} />
        </View>
        <View style={styles.texts}>
          <Text variant="body" color={tone}>
            {label}
          </Text>
          {subtitle ? (
            <Text variant="caption" color="textSecondary" style={{ marginTop: space.xxs }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {isToggle ? (
        // a11y-ignore: hidden from assistive tech; the parent row is the accessible switch
        <Switch
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          value={value}
          onValueChange={onValueChange}
          disabled={switchDisabled}
          trackColor={{ false: colors.borderStrong, true: colors.primary }}
          thumbColor={colors.onPrimary}
        />
      ) : onPress ? (
        <Icon name="chevronRight" size={ICON_SIZE} color="textMuted" />
      ) : null}
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  left: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  texts: { flex: 1 },
});
