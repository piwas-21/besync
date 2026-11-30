import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Skeleton, Text, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import type { LikeTarget } from './likeTarget';
import { FactsChips } from './FactsChips';
import { StoryActionBar, type BarHint, type BarUndo } from './StoryActionBar';
import { StoryHero } from './StoryHero';
import { StoryPhoto } from './StoryPhoto';
import { StoryPrompt } from './StoryPrompt';
import { StoryVoice } from './StoryVoice';
import { ProfileEndActions } from './ProfileEndActions';
import { SharedStrip } from './SharedStrip';
import { WhyYouTwoCard } from './WhyYouTwoCard';
import { buildDetailsView } from '../profileDetails/display/detailsModel';
import { AboutGroups, ChipSection, InterestsSection, LocationCard } from '../profileDetails/display/DetailSections';
import { buildFacts, buildStoryItems, type StoryItem, type StoryProfile } from './storyModel';
import { sharedStrip, type WhyReason } from './whyYouTwo';

export interface StoryActions {
  onPass: () => void;
  onLike: () => void;
  onSignal: () => void;
  /** Present for five seconds after a pass (T-120): the toast inside the bar. */
  undo?: BarUndo | null;
  /** One-time line about the Sync Signal. */
  hint?: BarHint | null;
}

interface Props {
  profile: StoryProfile;
  reasons: readonly WhyReason[];
  /** The public profile behind the card is still loading: prompts and voice are on their way. */
  detailLoading?: boolean;
  /** Safe-area bottom inset; the scroll content keeps this much clear beyond the measured bar. */
  insetBottom?: number;
  /**
   * Report / block: the "⋯" on the name row and the two text buttons at the end. Absent on a
   * person's own profile (the editor preview): then none of them.
   */
  safety?: { onMore: () => void; onReport: () => void; onBlock: () => void };
  /** Tells the Discover header when the content has scrolled (for its hairline). */
  onScrolledChange?: (scrolled: boolean) => void;
  /** Turns on hearts and Reply buttons. Absent on a plain profile (nothing to like). */
  onLikeTarget?: (target: LikeTarget) => void;
  /** Turns on the sticky action bar. */
  actions?: StoryActions;
  /** An optional card after the details, before the facts (the profile completeness nudge). */
  nudge?: React.ReactNode;
}

const HERO_HEIGHT_RATIO = 0.68;
const PHOTO_ASPECT_RATIO = 0.8;
const SKELETON_HEIGHT = 96;

/**
 * One person as a story: photo-first hero (name, age, badges), the "You both…" strip, why you two,
 * bio, Basics and Lifestyle chips, their words and photos, then interests, values and causes, a
 * few facts, a location card and, last, report and block.
 * Shared by Discover and the public profile; the like affordances and the action bar only
 * appear when the caller passes the handlers.
 */
export function ProfileStory({
  profile,
  reasons,
  detailLoading = false,
  insetBottom = 0,
  safety,
  onScrolledChange,
  onLikeTarget,
  actions,
  nudge,
}: Props) {
  const { colors, radius, space } = useTheme();
  const { height } = useWindowDimensions();
  const items = useMemo(() => buildStoryItems(profile), [profile]);
  const facts = useMemo(() => buildFacts(profile), [profile]);
  const view = useMemo(() => buildDetailsView(profile.details, profile.distanceKm), [profile]);
  const strip = useMemo(() => sharedStrip(reasons), [reasons]);
  const name = profile.displayName;
  const [barHeight, setBarHeight] = useState(0);
  const scrolled = useRef(false);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!onScrolledChange) return;
    const next = event.nativeEvent.contentOffset.y > 1;
    if (next === scrolled.current) return;
    scrolled.current = next;
    onScrolledChange(next);
  };
  const onBarLayout = (event: LayoutChangeEvent) => setBarHeight(Math.round(event.nativeEvent.layout.height));

  const photoTarget = (photo: { id?: string; url: string }, label: string): (() => void) | undefined =>
    onLikeTarget && photo.id
      ? () => onLikeTarget({ kind: 'photo', id: photo.id as string, url: photo.url, label })
      : undefined;

  const renderItem = (item: StoryItem) => {
    switch (item.kind) {
      case 'photo': {
        const label = t('discover.story.photoLabel', { name, position: item.position });
        return (
          <StoryPhoto
            key={`photo-${item.position}`}
            url={item.photo.url}
            label={label}
            likeLabel={t('discover.story.likePhoto', { name, position: item.position })}
            onLike={photoTarget(item.photo, label)}
            style={{ aspectRatio: PHOTO_ASPECT_RATIO, borderRadius: radius.lg }}
          />
        );
      }
      case 'prompt':
        return (
          <StoryPrompt
            key={`prompt-${item.prompt.id}`}
            prompt={item.prompt}
            onReply={
              onLikeTarget
                ? () =>
                    onLikeTarget({
                      kind: 'prompt',
                      id: item.prompt.id,
                      question: item.prompt.prompt.text,
                      answer: item.prompt.answer,
                    })
                : undefined
            }
          />
        );
      case 'voice':
        return (
          <StoryVoice
            key={`voice-${item.prompt.id}`}
            prompt={item.prompt}
            onReply={
              onLikeTarget
                ? () => onLikeTarget({ kind: 'voice', id: item.prompt.id, question: item.prompt.prompt.text })
                : undefined
            }
          />
        );
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        testID="profile-story"
        contentContainerStyle={{ paddingBottom: actions ? barHeight + insetBottom + space.lg : space.xxl }}
        showsVerticalScrollIndicator={false}
        onScroll={onScrolledChange ? onScroll : undefined}
        scrollEventThrottle={16}
      >
        <StoryHero
          profile={profile}
          height={Math.round(height * HERO_HEIGHT_RATIO)}
          onMore={safety?.onMore}
        />
        <View style={{ paddingHorizontal: screenGutter, paddingTop: space.lg }}>
          <SharedStrip chips={strip} />
          {reasons.length > 0 ? (
            <View style={{ marginBottom: space.lg }}>
              <WhyYouTwoCard reasons={reasons} />
            </View>
          ) : null}
          {profile.bio ? (
            <Text variant="body" style={{ marginBottom: space.lg }}>
              {profile.bio}
            </Text>
          ) : null}
          <AboutGroups basics={view.basics} lifestyle={view.lifestyle} />
          {items.map((item) => (
            <View key={itemKey(item)} style={{ marginBottom: space.lg }}>
              {renderItem(item)}
            </View>
          ))}
          {detailLoading ? (
            <View accessible accessibilityLabel={t('discover.story.loadingMore', { name })}>
              <View style={{ marginBottom: space.lg }}>
                <Skeleton height={SKELETON_HEIGHT} />
              </View>
              <Skeleton height={SKELETON_HEIGHT} />
            </View>
          ) : null}
          <InterestsSection interests={view.interests} favorite={view.favoriteInterest} />
          <ChipSection title={t('detailsView.values')} items={view.values} />
          <ChipSection title={t('detailsView.causes')} items={view.causes} />
          {nudge}
          <FactsChips facts={facts} />
          <LocationCard lines={view.location} />
          {safety ? <ProfileEndActions name={name} onReport={safety.onReport} onBlock={safety.onBlock} /> : null}
        </View>
      </ScrollView>

      {actions ? (
        <View
          testID="story-action-bar-wrap"
          onLayout={onBarLayout}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
        >
          <StoryActionBar name={name} {...actions} />
        </View>
      ) : null}
    </View>
  );
}

const itemKey = (item: StoryItem): string =>
  item.kind === 'photo' ? `photo-${item.position}` : `${item.kind}-${item.prompt.id}`;
