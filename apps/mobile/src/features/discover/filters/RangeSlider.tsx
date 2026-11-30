import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { useTheme } from '../../../design';

const THUMB = 28;
const TRACK = 4;
const HIT = 44;

/** Value for a drag: where the thumb started plus the finger's travel, snapped to the step and kept in range. */
export function valueFromDrag(start: number, dx: number, usable: number, min: number, max: number, step: number): number {
  if (usable <= 0) return start;
  const raw = start + (dx / usable) * (max - min);
  const snapped = Math.round(raw / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

interface Props {
  min: number;
  max: number;
  step?: number;
  /** Lower thumb value. With `singleThumb` it is not shown and stays at `min`. */
  low: number;
  high: number;
  onChange: (bound: 'min' | 'max', value: number) => void;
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

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !latest.current.disabled,
        onMoveShouldSetPanResponder: () => !latest.current.disabled,
        // The sheet scrolls: once a thumb is grabbed it keeps the gesture.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          startValue.current = latest.current.value;
        },
        onPanResponderMove: (_event, gesture) => {
          const l = latest.current;
          l.onMove(valueFromDrag(startValue.current, gesture.dx, l.usable, l.min, l.max, l.step));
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
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
      {...responder.panHandlers}
      style={{
        position: 'absolute',
        left: left - (HIT - THUMB) / 2,
        top: 0,
        width: HIT,
        height: HIT,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: THUMB,
          height: THUMB,
          borderRadius: THUMB / 2,
          backgroundColor: disabled ? colors.border : colors.primary,
          borderWidth: 3,
          borderColor: colors.surface,
        }}
      />
    </View>
  );
}

/**
 * A dual-thumb range control in plain React Native (PanResponder, no native module): it works
 * inside the Modal sheet, in Expo Go, and each thumb is adjustable for screen readers (increment
 * and decrement actions, `accessibilityValue`). Pushing one thumb past the other is up to the caller.
 */
export function RangeSlider({
  min,
  max,
  step = 1,
  low,
  high,
  onChange,
  lowLabel,
  highLabel,
  valueText = String,
  singleThumb = false,
  disabled = false,
  testID,
}: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const usable = Math.max(0, width - THUMB);
  const span = max - min || 1;
  const start = singleThumb ? 0 : ((low - min) / span) * usable;
  const end = ((high - min) / span) * usable;

  return (
    <View
      testID={testID}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ height: HIT, justifyContent: 'center', marginHorizontal: (HIT - THUMB) / 2 }}
    >
      <View style={{ height: TRACK, borderRadius: TRACK / 2, backgroundColor: colors.border }} />
      <View
        style={{
          position: 'absolute',
          left: start + THUMB / 2,
          width: Math.max(0, end - start),
          height: TRACK,
          borderRadius: TRACK / 2,
          backgroundColor: disabled ? colors.border : colors.primary,
        }}
      />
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
  );
}
