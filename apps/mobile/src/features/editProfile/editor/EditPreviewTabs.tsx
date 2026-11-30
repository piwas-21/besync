import React from 'react';
import { View } from 'react-native';
import { PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

export type EditorTab = 'edit' | 'preview';

interface Props {
  value: EditorTab;
  onChange: (tab: EditorTab) => void;
}

const TABS: readonly EditorTab[] = ['edit', 'preview'];

/** The two-segment control under the header: Edit · Preview. */
export function EditPreviewTabs({ value, onChange }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        padding: space.xxs,
        borderRadius: radius.full,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      {TABS.map((tab) => {
        const selected = tab === value;
        const label = t(tab === 'edit' ? 'editProfile.tab.edit' : 'editProfile.tab.preview');
        return (
          <PressableScale
            key={tab}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            haptic="selection"
            onPress={() => onChange(tab)}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.full,
              backgroundColor: selected ? colors.primarySoft : 'transparent',
            }}
          >
            <Text variant="label" color={selected ? 'onPrimarySoft' : 'textSecondary'}>
              {label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
