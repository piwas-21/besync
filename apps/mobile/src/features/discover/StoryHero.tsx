import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Badge, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { IntentionBadge } from '../../components/IntentionBadge';
import { StoryPhoto } from './StoryPhoto';
import type { SharedChip } from './whyYouTwo';
import type { StoryProfile } from './storyModel';

interface Props {
  profile: StoryProfile;
  height: number;
  /** Heart on the first photo; only passed when liking is possible and the photo has an id. */
  onLikePhoto?: () => void;
  /** The strongest thing you share (T-117); nothing is drawn without one. */
  sharedChip?: SharedChip | null;
}

const SCRIM_HEIGHT_RATIO = 0.55;
const SCRIM_STRENGTH = 0.88;
const HEART_ROOM = 72;

/** Darkens the lower part of the photo so the name stays readable on any picture. */
function Scrim() {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${SCRIM_HEIGHT_RATIO * 100}%` }}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="storyScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.scrim} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.scrim} stopOpacity={SCRIM_STRENGTH} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#storyScrim)" />
      </Svg>
    </View>
  );
}

/** First photo edge to edge, with name, age and badges on the scrim. */
export function StoryHero({ profile, height, onLikePhoto, sharedChip }: Props) {
  const { colors, space, radius } = useTheme();
  const first = profile.photos[0];
  const verified = profile.badges.includes('verified');
  const label = t('discover.story.photoLabel', { name: profile.displayName, position: 1 });

  const identity = (
    <>
      <Scrim />
      <View
        style={{
          position: 'absolute',
          left: space.lg,
          right: onLikePhoto ? HEART_ROOM : space.lg,
          bottom: space.lg,
        }}
      >
        {sharedChip ? (
          <View
            testID="shared-chip"
            accessible
            accessibilityLabel={sharedChip.accessibilityLabel}
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.trustSoft,
              borderRadius: radius.full,
              paddingHorizontal: space.sm,
              paddingVertical: space.xxs,
              marginBottom: space.xs,
            }}
          >
            {sharedChip.emoji ? (
              <Text
                variant="callout"
                accessible={false}
                importantForAccessibility="no"
                style={{ marginRight: space.xxs }}
              >
                {sharedChip.emoji}
              </Text>
            ) : null}
            <Text variant="callout" color="onTrustSoft">
              {sharedChip.label}
            </Text>
          </View>
        ) : null}
        <Text variant="display" color="onMedia" accessibilityRole="header">
          {profile.displayName}, {profile.age}
        </Text>
        {verified || profile.datingMode ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space.xs }}>
            {verified ? (
              <View style={{ marginRight: space.xs, marginBottom: space.xxs }}>
                <Badge label="Verified" variant="verified" />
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
        style={{ height, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}
        accessible
        accessibilityLabel={`${profile.displayName} has no photos`}
      >
        <Icon name="user" size={64} color="textMuted" />
        {identity}
      </View>
    );
  }

  return (
    <StoryPhoto
      url={first.url}
      label={label}
      likeLabel={`Like ${profile.displayName}'s first photo`}
      onLike={onLikePhoto}
      style={{ height }}
    >
      {identity}
    </StoryPhoto>
  );
}

