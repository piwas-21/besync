import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Badge, Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import { IntentionBadge } from '../../components/IntentionBadge';
import { SCRIM_HEIGHT_RATIO, SCRIM_STOPS } from './heroScrim';
import { StoryPhoto } from './StoryPhoto';
import type { StoryProfile } from './storyModel';

interface Props {
  profile: StoryProfile;
  height: number;
  /** The "⋯" report or block button on the name row; absent on a person's own preview. */
  onMore?: () => void;
}

/** Darkens the lower part of the photo so the name stays readable on any picture. */
function Scrim() {
  const { colors } = useTheme();
  return (
    <View
      testID="hero-scrim"
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${SCRIM_HEIGHT_RATIO * 100}%` }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="storyScrim" x1="0" y1="0" x2="0" y2="1">
            {SCRIM_STOPS.map(([offset, opacity]) => (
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
export function StoryHero({ profile, height, onMore }: Props) {
  const { colors, radius, space } = useTheme();
  const first = profile.photos[0];
  const verified = profile.badges.includes('verified');
  const label = t('discover.story.photoLabel', { name: profile.displayName, position: 1 });
  const shape = { height, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg };

  const identity = (
    <>
      <Scrim />
      <View
        testID="hero-identity"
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
