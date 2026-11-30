import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptics } from '../haptics';
import { useTheme } from '../ThemeContext';
import type { ColorRoles } from '../tokens/colors';
import { elevation } from '../tokens/elevation';
import { PressableScale } from './PressableScale';

export const SWITCH_WIDTH = 51;
export const SWITCH_HEIGHT = 31;
const KNOB = 27;
const KNOB_INSET = (SWITCH_HEIGHT - KNOB) / 2;
const KNOB_TRAVEL = SWITCH_WIDTH - KNOB - KNOB_INSET * 2;
/** 31 pt track plus this on each side gives the 44 pt touch height. */
const HIT_SLOP = { top: 7, bottom: 7, left: 4, right: 4 } as const;

export type SwitchTone = 'default' | 'vault';

export interface SwitchColors {
  off: string;
  on: string;
  knob: string;
  /** Hairline around the knob (disabled only: a flat knob needs an edge). */
  knobEdge: string;
}

/**
 * Track and knob colours. Off is the 3:1 control token, on is terracotta (the Vault's seal on its
 * dark ground). Disabled uses one flat neutral for both states, so a disabled switch never looks on.
 */
export function switchColors(colors: ColorRoles, tone: SwitchTone, disabled: boolean): SwitchColors {
  if (disabled) return { off: colors.border, on: colors.border, knob: colors.surface, knobEdge: colors.borderStrong };
  if (tone === 'vault') {
    return { off: colors.vaultControlOff, on: colors.seal, knob: colors.vaultText, knobEdge: 'transparent' };
  }
  return { off: colors.controlOff, on: colors.primary, knob: colors.controlKnob, knobEdge: 'transparent' };
}

interface BaseProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityHint?: string;
  /** Call sites state the role too, so the static accessibility guard can see it. */
  accessibilityRole?: 'switch';
  disabled?: boolean;
  tone?: SwitchTone;
  /**
   * Draws the switch only: no touch target, hidden from assistive tech. For a row that is itself
   * the switch (SettingRow), where this is the picture of its state.
   */
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** A decorative switch has no name (hidden from assistive tech); every other one needs a label. */
type Props = BaseProps &
  ({ decorative: true; accessibilityLabel?: string } | { decorative?: false; accessibilityLabel: string });

/**
 * The BeSync switch: 51 x 31 track with a 44 pt touch height, a white knob with a soft shadow, an
 * off track that holds 3:1 on its surface (WCAG 1.4.11) and a spring of about 200 ms that is
 * instant under Reduce Motion. Plays the toggle haptic.
 */
export function Switch({
  value,
  onValueChange,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  tone = 'default',
  decorative = false,
  testID,
  style,
}: Props) {
  const { colors, reduceMotion, motion } = useTheme();
  const palette = switchColors(colors, tone, disabled);
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    const target = value ? 1 : 0;
    progress.value = reduceMotion ? target : withSpring(target, motion.springs.control);
  }, [value, reduceMotion, motion, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [palette.off, palette.on]),
  }));
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value * KNOB_TRAVEL }] }));

  const picture = (
    <Animated.View style={[styles.track, trackStyle, style]}>
      <Animated.View
        style={[
          styles.knob,
          { backgroundColor: palette.knob, borderColor: palette.knobEdge },
          disabled ? null : elevation.knob,
          knobStyle,
        ]}
      />
    </Animated.View>
  );

  if (decorative) {
    return (
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        pointerEvents="none"
      >
        {picture}
      </View>
    );
  }

  return (
    <PressableScale
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? ''}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={HIT_SLOP}
      onPress={() => {
        haptics.toggle(!value);
        onValueChange(!value);
      }}
    >
      {picture}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  track: {
    width: SWITCH_WIDTH,
    height: SWITCH_HEIGHT,
    borderRadius: SWITCH_HEIGHT / 2,
    justifyContent: 'center',
    paddingHorizontal: KNOB_INSET,
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
