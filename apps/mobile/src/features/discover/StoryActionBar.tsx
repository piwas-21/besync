import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { t } from '../../i18n';
import { UndoPassToast } from './UndoPassToast';
import { ACTION_BOTTOM, ACTION_GAP, ACTION_SIZE, ACTION_ZONE, SIGNAL_SIZE } from './layout';
import { Icon, PressableScale, Text, screenGutter, useTheme, type ColorRole, type IconName } from '../../design';

/** The "Passed on {name} · Undo" pill, shown above the buttons for five seconds after a pass. */
export interface BarUndo {
  name: string;
  seq: number;
  onUndo: () => void;
  onExpire: () => void;
  busy?: boolean;
}

interface Props {
  name: string;
  onPass: () => void;
  onLike: () => void;
  onSignal: () => void;
  undo?: BarUndo | null;
}

/** The name a long press shows above a button (a round button has no visible label). */
type Tooltip = 'pass' | 'signal' | 'like';

const TOOLTIP_WIDTH = 160;
const TOOLTIP_GAP = 8;
const UNDO_GAP = 12;
const PRESSED_SCALE = 0.94;
const ICON_SIZE = 28;

/** Content fades out above the buttons instead of being cut off by a bar edge: no bar, only a scrim. */
function BottomFade() {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: ACTION_ZONE }}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="actionFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg} stopOpacity={0} />
            <Stop offset="0.45" stopColor={colors.bg} stopOpacity={0.7} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={0.96} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#actionFade)" />
      </Svg>
    </View>
  );
}

interface ButtonProps {
  testID: string;
  size: number;
  icon: IconName;
  iconWeight: 'regular' | 'fill';
  iconColor: ColorRole;
  fill: string;
  borderColor: string;
  accessibilityLabel: string;
  tooltip: string;
  showTooltip: boolean;
  haptic: 'selection' | 'commit';
  onPress: () => void;
  onTooltip: (shown: boolean) => void;
}

/** One round floating button: a spring press (0.94), one soft shadow, a long press names it. */
function ActionButton({
  testID,
  size,
  icon,
  iconWeight,
  iconColor,
  fill,
  borderColor,
  accessibilityLabel,
  tooltip,
  showTooltip,
  haptic,
  onPress,
  onTooltip,
}: Readonly<ButtonProps>) {
  const { colors, radius, space, elevation } = useTheme();
  return (
    <View style={{ width: size, height: size }}>
      {showTooltip ? (
        <View
          testID={`${testID}-tooltip`}
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: size + TOOLTIP_GAP,
            left: (size - TOOLTIP_WIDTH) / 2,
            width: TOOLTIP_WIDTH,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              backgroundColor: colors.text,
              borderRadius: radius.full,
              paddingHorizontal: space.sm,
              paddingVertical: space.xxs,
            }}
          >
            <Text variant="label" color="bg" numberOfLines={1}>
              {tooltip}
            </Text>
          </View>
        </View>
      ) : null}
      <PressableScale
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        haptic={haptic}
        pressedScale={PRESSED_SCALE}
        onPress={onPress}
        onLongPress={() => onTooltip(true)}
        onPressOut={() => onTooltip(false)}
        style={[
          elevation.float,
          {
            width: size,
            height: size,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor,
            backgroundColor: fill,
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}
      >
        <Icon name={icon} size={ICON_SIZE} weight={iconWeight} color={iconColor} />
      </PressableScale>
    </View>
  );
}

/**
 * The floating actions: three round buttons, centred, with equal gaps and no bar behind them. Not for
 * me (60, glass-light surface), Sync Signal (52, gold), Like (60, terracotta). Selection haptic on Pass
 * and Like (Like only opens the sheet; its Send gives the light impact), a light impact on the Sync
 * Signal. Absolute at the bottom of the story; the scroll content leaves ACTION_CLEARANCE free.
 */
export function StoryActionBar({ name, onPass, onLike, onSignal, undo }: Readonly<Props>) {
  const { colors } = useTheme();
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  const toggle = (which: Tooltip) => (shown: boolean) =>
    setTooltip((current) => {
      if (shown) return which;
      return current === which ? null : current;
    });

  return (
    <View testID="story-action-bar" pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <BottomFade />
      {undo ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: screenGutter,
            right: screenGutter,
            bottom: ACTION_BOTTOM + ACTION_SIZE + UNDO_GAP,
          }}
        >
          <UndoPassToast {...undo} />
        </View>
      ) : null}
      <View
        testID="action-row"
        pointerEvents="box-none"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          paddingBottom: ACTION_BOTTOM,
          gap: ACTION_GAP,
        }}
      >
        <ActionButton
          testID="action-pass"
          size={ACTION_SIZE}
          icon="close"
          iconWeight="regular"
          iconColor="text"
          fill={colors.surface}
          borderColor={colors.borderStrong}
          accessibilityLabel={t('discover.story.pass')}
          tooltip={t('discover.story.pass')}
          showTooltip={tooltip === 'pass'}
          haptic="selection"
          onPress={onPass}
          onTooltip={toggle('pass')}
        />
        <ActionButton
          testID="action-signal"
          size={SIGNAL_SIZE}
          icon="syncSignal"
          iconWeight="fill"
          iconColor="onAccent"
          fill={colors.accent}
          borderColor={colors.accent}
          accessibilityLabel={t('discover.story.signalA11y')}
          tooltip={t('discover.story.signal')}
          showTooltip={tooltip === 'signal'}
          haptic="commit"
          onPress={onSignal}
          onTooltip={toggle('signal')}
        />
        <ActionButton
          testID="action-like"
          size={ACTION_SIZE}
          icon="heart"
          iconWeight="fill"
          iconColor="onPrimary"
          fill={colors.primary}
          borderColor={colors.primary}
          accessibilityLabel={t('discover.story.like', { name })}
          tooltip={t('discover.story.likeShort')}
          showTooltip={tooltip === 'like'}
          haptic="selection"
          onPress={onLike}
          onTooltip={toggle('like')}
        />
      </View>
    </View>
  );
}
