// design: tokens-only
/**
 * The bottom tab bar (T-076): chrome on a glass surface (blur / Liquid Glass; solid under Reduce
 * Transparency and on Android). Each tab is a labelled "tab" control; a badge (the your-turn
 * count) is drawn over the icon and spoken as part of the tab's label by the caller.
 * It renders what the screen options say, so it knows nothing about Discover, Chats or Profile.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { GlassSurface, PressableScale, Text, minTouchTarget, useTheme } from '../design';

const BADGE_MAX = 99;
const ICON_SIZE = 24;

export function GlassTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const { colors, radius, space } = useTheme();

  return (
    <GlassSurface
      testID="glass-tab-bar"
      style={{
        paddingBottom: insets.bottom,
        paddingTop: space.xxs,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
      }}
    >
      <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = state.index === index;
          const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : (options.title ?? route.name);
          const badge = options.tabBarBadge;
          const hasBadge = badge !== undefined && badge !== '' && badge !== 0;
          const badgeText = typeof badge === 'number' && badge > BADGE_MAX ? `${BADGE_MAX}+` : String(badge);
          const tone = focused ? 'primary' : 'textMuted';

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };

          return (
            <PressableScale
              key={route.key}
              testID={options.tabBarButtonTestID ?? `tab-${route.name}`}
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              accessibilityState={{ selected: focused }}
              haptic="selection"
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              style={[styles.item, { paddingVertical: space.xxs }]}
            >
              <View style={styles.iconBox}>
                {options.tabBarIcon?.({ focused, color: colors[tone], size: ICON_SIZE })}
                {hasBadge ? (
                  <View
                    testID={`tab-badge-${route.name}`}
                    // Spoken through the tab's own label, so the bubble itself stays silent.
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[
                      styles.badge,
                      {
                        backgroundColor: colors.primary,
                        borderRadius: radius.full,
                        paddingHorizontal: space.xxs,
                        borderColor: colors.bg,
                      },
                    ]}
                  >
                    <Text variant="label" color="onPrimary">
                      {badgeText}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="caption" color={tone} numberOfLines={1}>
                {label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  item: { flex: 1, minHeight: minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  iconBox: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -12,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
