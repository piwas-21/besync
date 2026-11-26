import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch } from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';

export interface SettingRowProps {
  label: string;
  icon: string;
  onPress?: () => void;
  value?: boolean;
  onValueChange?: (val: boolean) => void;
  switchDisabled?: boolean;
  destructive?: boolean;
  subtitle?: string;
}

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
  const isToggle = onValueChange !== undefined && value !== undefined;
  const handlePress = isToggle ? () => onValueChange(!value) : onPress;
  const disabled = isToggle ? !!switchDisabled : !onPress;

  return (
    <TouchableOpacity
      accessibilityRole={isToggle ? 'switch' : 'button'}
      accessibilityLabel={label}
      accessibilityState={isToggle ? { checked: value, disabled } : { disabled }}
      style={styles.settingRow}
      onPress={handlePress}
      disabled={disabled}
    >
      <View style={styles.settingLeft}>
        <Text style={styles.settingIcon}>{icon}</Text>
        <View>
          <Text style={[styles.settingLabel, destructive && styles.destructiveText]}>{label}</Text>
          {subtitle && <Text style={styles.settingSubtitle}>{subtitle}</Text>}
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
          trackColor={{ false: COLORS.border, true: COLORS.primary }}
          thumbColor="#FFFFFF"
        />
      ) : onPress ? (
        <Text style={styles.chevron}>›</Text>
      ) : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  settingIcon: {
    fontSize: 20,
    width: 28,
    textAlign: 'center',
  },
  settingLabel: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  settingSubtitle: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  destructiveText: {
    color: '#FF5252',
  },
  chevron: {
    fontSize: 24,
    color: COLORS.textMuted,
    fontWeight: '300',
  },
});
