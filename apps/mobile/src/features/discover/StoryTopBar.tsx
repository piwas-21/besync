import React from 'react';
import { View } from 'react-native';
import { Button, GlassSurface, Icon, PressableScale, Text, minTouchTarget, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';

/** A one-time explanation under the counter; the caller decides when it is shown. */
export interface TopTip {
  text: string;
  dismissLabel: string;
  onDismiss: () => void;
}

interface Props {
  /** "Today · 4 of 10"; leave empty on a plain profile. */
  label?: string;
  /** Shown once under the counter (first use). */
  tip?: TopTip | null;
  /** Distance from the top of the screen to keep clear (status bar). */
  insetTop: number;
  /** Leave out to show no report / block button (a person's own preview). */
  onOverflow?: () => void;
  /** Extra control before the overflow button (the Discover filter button). */
  trailing?: React.ReactNode;
}

/**
 * Floating glass bar over the hero. Left: where you are in today's picks. Right: at most two
 * labelled controls, Filters (Discover only) and "Report or block". Wraps below the counter on a
 * narrow phone instead of squeezing the labels.
 */
export function StoryTopBar({ label, tip, insetTop, onOverflow, trailing }: Props) {
  const { radius, space } = useTheme();
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: insetTop + space.xs, left: screenGutter, right: screenGutter }}
    >
      <View
        pointerEvents="box-none"
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', rowGap: space.xs }}
      >
        {label ? (
          <GlassSurface
            style={{
              minHeight: minTouchTarget,
              borderRadius: radius.full,
              overflow: 'hidden',
              paddingHorizontal: space.md,
              justifyContent: 'center',
              flexShrink: 1,
            }}
          >
            <Text variant="label" numberOfLines={1} accessibilityRole="header">
              {label}
            </Text>
          </GlassSurface>
        ) : null}
        {trailing || onOverflow ? (
          <GlassSurface
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              minHeight: minTouchTarget,
              borderRadius: radius.full,
              overflow: 'hidden',
              marginLeft: 'auto',
            }}
          >
            {trailing}
            {onOverflow ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={t('discover.deck.overflow')}
                testID="story-overflow"
                onPress={onOverflow}
                style={{
                  minHeight: minTouchTarget,
                  minWidth: minTouchTarget,
                  paddingHorizontal: space.sm,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="flag" size={18} />
                <Text variant="label" style={{ marginLeft: space.xs }}>
                  {t('discover.deck.overflow')}
                </Text>
              </PressableScale>
            ) : null}
          </GlassSurface>
        ) : null}
      </View>
      {tip ? (
        <GlassSurface
          testID="today-tip"
          style={{
            alignSelf: 'flex-start',
            marginTop: space.xs,
            maxWidth: 280,
            borderRadius: radius.lg,
            overflow: 'hidden',
            paddingLeft: space.md,
            paddingVertical: space.xs,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Text variant="callout" style={{ flexShrink: 1 }}>
            {tip.text}
          </Text>
          <Button label={tip.dismissLabel} variant="quiet" size="sm" onPress={tip.onDismiss} />
        </GlassSurface>
      ) : null}
    </View>
  );
}
