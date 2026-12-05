import React, { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Badge, Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import { IntentionBadge } from '../../components/IntentionBadge';
import { IDENTITY_ESTIMATE, scrimHeight, scrimStops } from './heroScrim';
import { StoryPhoto } from './StoryPhoto';
import type { StoryProfile } from './storyModel';

/** The name stops growing here, so two lines and the badges always fit on the hero. */
const NAME_MAX_FONT_SCALE = 1.3;

interface Props {
  profile: StoryProfile;
  height: number;
  /** The "⋯" report or block button on the name row; absent on a person's own preview. */
  onMore?: () => void;
  /** A few vitals as one line under the name ("Amsterdam · 4 km away"), used when there are too few for a row. */
  metaLine?: string | null;
}

/** Darkens the lower part of the photo so the name stays readable on any picture, at any font scale. */
function Scrim({ heroHeight, blockHeight }: Readonly<{ heroHeight: number; blockHeight: number }>) {
  const { colors } = useTheme();
  return (
    <View
      testID="hero-scrim"
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: scrimHeight(heroHeight, blockHeight) }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="storyScrim" x1="0" y1="0" x2="0" y2="1">
            {scrimStops(heroHeight, blockHeight).map(([offset, opacity]) => (
              <Stop key={offset} offset={offset} stopColor={colors.scrim} stopOpacity={opacity} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#storyScrim)" />
      </Svg>
    </View>
  );
}

/**
 * First photo edge to edge with a 24 radius at the bottom. Only the name, age, the verified seal and
 * the intention sit on it (on the scrim), plus the "⋯" on the name row. No heart: Like lives in the
 * action bar.
 */
export function StoryHero({ profile, height, onMore, metaLine }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  const first = profile.photos[0];
  const verified = profile.badges.includes('verified');
  const label = t('discover.story.photoLabel', { name: profile.displayName, position: 1 });
  const shape = { height, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg };
  // The name block as measured (plus its bottom gutter): the scrim is sized from it, not from a guess.
  const [blockHeight, setBlockHeight] = useState(IDENTITY_ESTIMATE);

  const identity = (
    <>
      <Scrim heroHeight={height} blockHeight={blockHeight} />
      <View
        testID="hero-identity"
        onLayout={(event: LayoutChangeEvent) => setBlockHeight(Math.round(event.nativeEvent.layout.height) + space.lg)}
        style={{
          position: 'absolute',
          left: space.lg,
          right: space.lg,
          bottom: space.lg,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text
            variant="display"
            color="onMedia"
            accessibilityRole="header"
            numberOfLines={2}
            maxFontSizeMultiplier={NAME_MAX_FONT_SCALE}
            style={{ flexShrink: 1 }}
          >
            {profile.displayName}, {profile.age}
          </Text>
          {onMore ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t('discover.deck.overflow')}
              testID="story-overflow"
              onPress={onMore}
              style={{ width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="more" size={24} color="onMedia" />
            </PressableScale>
          ) : null}
        </View>
        {metaLine ? (
          <Text
            testID="hero-meta"
            variant="callout"
            color="onMedia"
            numberOfLines={2}
            maxFontSizeMultiplier={NAME_MAX_FONT_SCALE}
            style={{ marginTop: space.xxs }}
          >
            {metaLine}
          </Text>
        ) : null}
        {verified || profile.datingMode ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space.xs }}>
            {verified ? (
              <View style={{ marginRight: space.xs, marginBottom: space.xxs }}>
                <Badge label={t('verification.status.done')} variant="verified" />
              </View>
            ) : null}
            {profile.datingMode ? (
              <View style={{ marginBottom: space.xxs }}>
                <IntentionBadge mode={profile.datingMode} size="md" />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </>
  );

  if (!first) {
    return (
      <View
        style={[
          shape,
          { backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
        ]}
        accessible
        accessibilityLabel={t('discover.story.noPhotos', { name: profile.displayName })}
      >
        <Icon name="profile" size={64} color="textMuted" />
        {identity}
      </View>
    );
  }

  return (
    <StoryPhoto testID="story-hero" url={first.url} label={label} style={shape}>
      {identity}
    </StoryPhoto>
  );
}
