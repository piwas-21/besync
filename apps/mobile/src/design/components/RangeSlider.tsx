import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { haptics } from '../haptics';
import { useTheme } from '../ThemeContext';
import { elevation } from '../tokens/elevation';
import { Text } from './Text';

export const THUMB = 28;
export const THUMB_HIT = 48;
export const TRACK = 6;

/** Value for a drag: where the thumb started plus the finger's travel, snapped to the step and kept in range. */
export function valueFromDrag(start: number, dx: number, usable: number, min: number, max: number, step: number): number {
  if (usable <= 0) return start;
  const raw = start + (dx / usable) * (max - min);
  const snapped = Math.round(raw / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

/**
 * Where the filled part of the track sits, in points from the track's left end. It always starts at
 * the lower bound: the left end of the track with one thumb, the lower thumb's centre with two.
 */
export function fillSpan(
  low: number,
  high: number,
  min: number,
  max: number,
  usable: number,
  singleThumb: boolean,
): { left: number; width: number } {
  const span = max - min || 1;
  const left = singleThumb ? 0 : ((low - min) / span) * usable;
  const right = ((high - min) / span) * usable;
  return { left, width: Math.max(0, right - left) };
}

interface Props {
  min: number;
  max: number;
  step?: number;
  /** Lower thumb value. With `singleThumb` it is not shown and the fill starts at the left end. */
  low: number;
  high: number;
  onChange: (bound: 'min' | 'max', value: number) => void;
  /** The live value, shown above the track as a heading: "25–34", "Up to 40 km", "No limit". */
  heading: string;
  /** Sits to the right of the heading (the height unit switch). */
  headingAccessory?: React.ReactNode;
  /** Screen reader names of the two thumbs, for example "Minimum age" / "Maximum age". */
  lowLabel: string;
  highLabel: string;
  /** Spoken value, for example "25 years" (default: the number). */
  valueText?: (value: number) => string;
  /** Only the upper thumb (a "no further than" limit such as distance). */
  singleThumb?: boolean;
  disabled?: boolean;
  testID: string;
}

interface ThumbProps {
  testID: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  usable: number;
  disabled: boolean;
  valueText: (value: number) => string;
  onMove: (value: number) => void;
}

function Thumb({ testID, label, value, min, max, step, usable, disabled, valueText, onMove }: ThumbProps) {
  const { colors } = useTheme();
  const latest = useRef({ value, min, max, step, usable, disabled, onMove });
  latest.current = { value, min, max, step, usable, disabled, onMove };
  const startValue = useRef(value);
  const lastStep = useRef(value);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !latest.current.disabled,
        onMoveShouldSetPanResponder: () => !latest.current.disabled,
        // The sheet scrolls: once a thumb is grabbed it keeps the gesture.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          startValue.current = latest.current.value;
          lastStep.current = latest.current.value;
        },
        onPanResponderMove: (_event, gesture) => {
          const l = latest.current;
          const next = valueFromDrag(startValue.current, gesture.dx, l.usable, l.min, l.max, l.step);
          // One tick per step crossed, none while the thumb rests against an end.
          if (next !== lastStep.current) {
            lastStep.current = next;
            haptics.tick();
          }
          l.onMove(next);
        },
      }),
    [],
  );

  const nudge = (direction: 1 | -1) => onMove(Math.min(max, Math.max(min, value + direction * step)));
  const onAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'increment') nudge(1);
    else if (event.nativeEvent.actionName === 'decrement') nudge(-1);
  };
  const left = usable > 0 ? ((value - min) / (max - min)) * usable : 0;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: valueText(value) }}
      accessibilityState={{ disabled }}
      // The heading is the one live region; the thumb must not announce the same change again.
      accessibilityLiveRegion="none"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
      {...responder.panHandlers}
      style={{
        position: 'absolute',
        left: left - (THUMB_HIT - THUMB) / 2,
        top: 0,
        width: THUMB_HIT,
        height: THUMB_HIT,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={[
          {
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: disabled ? colors.border : colors.primary,
            borderWidth: 3,
            borderColor: colors.surface,
          },
          disabled ? null : elevation.knob,
        ]}
      />
    </View>
  );
}

/**
 * A range control in plain React Native (PanResponder, no native module): it works inside the
 * Modal sheet and in Expo Go. The live value is a heading above the track. Each thumb is 28 pt
 * with a 48 pt touch area and is adjustable for screen readers (increment and decrement actions,
 * `accessibilityValue`). Pushing one thumb past the other is up to the caller.
 */
export function RangeSlider({
  min,
  max,
  step = 1,
  low,
  high,
  onChange,
  heading,
  headingAccessory,
  lowLabel,
  highLabel,
  valueText = String,
  singleThumb = false,
  disabled = false,
  testID,
}: Props) {
  const { colors, space } = useTheme();
  const [width, setWidth] = useState(0);
  const usable = Math.max(0, width - THUMB);
  const fill = fillSpan(low, high, min, max, usable, singleThumb);

  return (
    <View testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 }}>
        <Text
          variant="headline"
          accessibilityLiveRegion="polite"
          style={{ flexShrink: 1 }}
          testID={`${testID}-value`}
        >
          {heading}
        </Text>
        {headingAccessory}
      </View>
      <View
        testID={`${testID}-area`}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: THUMB_HIT, marginTop: space.xxs, marginHorizontal: (THUMB_HIT - THUMB) / 2 }}
      >
        <View
          testID={`${testID}-track`}
          style={{
            position: 'absolute',
            left: THUMB / 2,
            width: usable,
            top: (THUMB_HIT - TRACK) / 2,
            height: TRACK,
            borderRadius: TRACK / 2,
            backgroundColor: disabled ? colors.border : colors.controlOff,
            overflow: 'hidden',
          }}
        >
          <View
            testID={`${testID}-fill`}
            style={{
              position: 'absolute',
              left: fill.left,
              width: fill.width,
              height: TRACK,
              borderRadius: TRACK / 2,
              backgroundColor: disabled ? colors.borderStrong : colors.primary,
            }}
          />
        </View>
        {singleThumb ? null : (
          <Thumb
            testID={`${testID}-low`}
            label={lowLabel}
            value={low}
            min={min}
            max={max}
            step={step}
            usable={usable}
            disabled={disabled}
            valueText={valueText}
            onMove={(v) => onChange('min', v)}
          />
        )}
        <Thumb
          testID={`${testID}-high`}
          label={highLabel}
          value={high}
          min={min}
          max={max}
          step={step}
          usable={usable}
          disabled={disabled}
          valueText={valueText}
          onMove={(v) => onChange('max', v)}
        />
      </View>
    </View>
  );
}
