import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { t } from '../../i18n';
import { UndoPassToast } from './UndoPassToast';
import { Button, GlassSurface, Icon, PressableScale, Text, screenGutter, useTheme } from '../../design';

/** The "Passed on {name} · Undo" toast, shown inside the bar for five seconds after a pass. */
export interface BarUndo {
  name: string;
  seq: number;
  onUndo: () => void;
  onExpire: () => void;
  busy?: boolean;
}

/** A one-time line above the buttons (what a Sync Signal is). */
export interface BarHint {
  text: string;
  dismissLabel: string;
  onDismiss: () => void;
}

interface Props {
  name: string;
  onPass: () => void;
  onLike: () => void;
  onSignal: () => void;
  undo?: BarUndo | null;
  hint?: BarHint | null;
}

const LIKE_SIZE = 52;
const FADE_HEIGHT = 28;

/** Content fades out above the bar instead of being cut off by its top edge. */
function TopFade() {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, top: -FADE_HEIGHT, height: FADE_HEIGHT }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="barFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={0.9} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#barFade)" />
      </Svg>
    </View>
  );
}

/**
 * The sticky action bar: Not for me (secondary, left), Like (outlined, middle), Sync Signal (primary,
 * right). Lays out in normal flow; the caller pins and measures it. Selection haptic on Pass and Like
 * (Like only opens the sheet; its Send gives the light impact), a light impact on the Sync Signal.
 */
export function StoryActionBar({ name, onPass, onLike, onSignal, undo, hint }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <View>
      <TopFade />
      <GlassSurface
        testID="story-action-bar"
        style={{
          paddingHorizontal: screenGutter,
          paddingTop: space.sm,
          paddingBottom: space.md,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        {undo ? <UndoPassToast {...undo} /> : null}
        {hint ? (
          <View testID="signal-hint" style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.xs }}>
            <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
              {hint.text}
            </Text>
            <Button label={hint.dismissLabel} variant="quiet" size="sm" onPress={hint.onDismiss} />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Button
            label={t('discover.story.pass')}
            variant="secondary"
            haptic="selection"
            onPress={onPass}
            style={{ paddingHorizontal: space.md }}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('discover.story.like', { name })}
            haptic="selection"
            onPress={onLike}
            style={{
              width: LIKE_SIZE,
              height: LIKE_SIZE,
              marginHorizontal: space.xs,
              borderRadius: radius.full,
              borderWidth: 1.5,
              borderColor: colors.primary,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="heart" size={24} color="primary" />
          </PressableScale>
          <Button
            label={t('discover.story.signal')}
            accessibilityLabel={t('discover.story.signalA11y')}
            haptic="commit"
            onPress={onSignal}
            style={{ flex: 1, paddingHorizontal: space.md }}
          />
        </View>
      </GlassSurface>
    </View>
  );
}
