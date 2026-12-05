import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  View,
  type AccessibilityActionEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { haptics, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { HeightUnit } from '../../discover/filters/heightUnits';
import { nearestStop, spokenHeight, type HeightStop } from './heightScale';

/** One row of the wheel: also the 44 pt touch height of the spec. */
export const WHEEL_ITEM_HEIGHT = 44;
const VISIBLE_ROWS = 5;
const PADDING_ROWS = (VISIBLE_ROWS - 1) / 2;

interface Props {
  stops: readonly HeightStop[];
  unit: HeightUnit;
  /** The chosen height in cm (the nearest stop is shown). */
  valueCm: number;
  onChange: (cm: number) => void;
}

const indexAt = (y: number, count: number) => Math.min(count - 1, Math.max(0, Math.round(y / WHEEL_ITEM_HEIGHT)));

/**
 * A snapping wheel for the height: a ScrollView that snaps row by row (pure JS, so it runs in Expo
 * Go), one tick haptic for each row it passes, and the chosen row in the middle band. Screen readers
 * get one adjustable control: swipe up or down to change by one stop.
 */
export function HeightWheel({ stops, unit, valueCm, onChange }: Readonly<Props>) {
  const { colors, space, radius, reduceMotion } = useTheme();
  const ref = useRef<ScrollViewInstance>(null);
  const selected = nearestStop(stops, valueCm);
  const [active, setActive] = useState(selected);
  const lastTick = useRef(selected);

  // Bring the wheel to the chosen row on mount and whenever the value or the unit changes from outside.
  useEffect(() => {
    setActive(selected);
    lastTick.current = selected;
    ref.current?.scrollTo({ y: selected * WHEEL_ITEM_HEIGHT, animated: false });
  }, [selected, stops]);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = indexAt(event.nativeEvent.contentOffset.y, stops.length);
      if (index === lastTick.current) return;
      lastTick.current = index;
      setActive(index);
      haptics.tick();
    },
    [stops.length],
  );

  const settle = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = indexAt(event.nativeEvent.contentOffset.y, stops.length);
      const stop = stops[index];
      if (stop && stop.cm !== stops[selected]?.cm) onChange(stop.cm);
    },
    [onChange, selected, stops],
  );

  const step = useCallback(
    (delta: number) => {
      const index = Math.min(stops.length - 1, Math.max(0, selected + delta));
      const stop = stops[index];
      if (!stop || index === selected) return;
      ref.current?.scrollTo({ y: index * WHEEL_ITEM_HEIGHT, animated: !reduceMotion });
      onChange(stop.cm);
    },
    [onChange, reduceMotion, selected, stops],
  );

  const onAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (event.nativeEvent.actionName === 'increment') step(1);
      else if (event.nativeEvent.actionName === 'decrement') step(-1);
    },
    [step],
  );

  const current = stops[selected];
  return (
    <View
      testID="height-wheel"
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('editorV3.height.wheel')}
      accessibilityHint={t('editorV3.height.wheelHint')}
      accessibilityValue={{ text: current ? spokenHeight(current, unit) : '' }}
      accessibilityActions={[
        { name: 'increment', label: t('editorV3.height.increase') },
        { name: 'decrement', label: t('editorV3.height.decrease') },
      ]}
      onAccessibilityAction={onAction}
      style={{ height: WHEEL_ITEM_HEIGHT * VISIBLE_ROWS }}
    >
      {/* The chosen band: two hairlines around the middle row. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: WHEEL_ITEM_HEIGHT * PADDING_ROWS,
          left: 0,
          right: 0,
          height: WHEEL_ITEM_HEIGHT,
          borderRadius: radius.md,
          backgroundColor: colors.primarySoft,
        }}
      />
      <ScrollView
        ref={ref}
        testID="height-wheel-scroll"
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        contentOffset={{ x: 0, y: selected * WHEEL_ITEM_HEIGHT }}
        snapToInterval={WHEEL_ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={onScroll}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        contentContainerStyle={{ paddingVertical: WHEEL_ITEM_HEIGHT * PADDING_ROWS }}
      >
        {stops.map((stop, index) => (
          <View
            key={`${unit}-${stop.cm}`}
            style={{ height: WHEEL_ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md }}
          >
            <Text variant={index === active ? 'title2' : 'body'} color={index === active ? 'onPrimarySoft' : 'textSecondary'}>
              {stop.label}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
