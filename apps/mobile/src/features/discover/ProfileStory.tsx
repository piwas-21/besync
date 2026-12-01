import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Skeleton, Text, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import type { LikeTarget } from './likeTarget';
import { FactsChips } from './FactsChips';
import { StoryActionBar, type BarUndo } from './StoryActionBar';
import { StoryHero } from './StoryHero';
import { StoryPhoto } from './StoryPhoto';
import { StoryPrompt } from './StoryPrompt';
import { StoryVoice } from './StoryVoice';
import { ProfileEndActions } from './ProfileEndActions';
import { VitalsRow } from './VitalsRow';
import { YouTwoCard } from './YouTwoCard';
import { ACTION_CLEARANCE, heroHeightFor } from './layout';
import { useAfterDelay } from './useAfterDelay';
import { MIN_VITALS_FOR_ROW, VITAL_DETAIL_KEYS, buildVitals, vitalsMetaLine } from './vitalsModel';
import { buildDetailsView } from '../profileDetails/display/detailsModel';
import { AboutGroups, ChipSection, InterestsSection } from '../profileDetails/display/DetailSections';
import { buildFacts, buildStorySections, genderLabel, type StoryItem, type StoryProfile } from './storyModel';
import { youTwo, type WhyReason } from './whyYouTwo';

export interface StoryActions {
  onPass: () => void;
  onLike: () => void;
  onSignal: () => void;
  /** Present for five seconds after a pass (T-120): the pill above the buttons. */
  undo?: BarUndo | null;
}

interface Props {
  profile: StoryProfile;
  reasons: readonly WhyReason[];
  /** The public profile behind the card is still loading: prompts and voice are on their way. */
  detailLoading?: boolean;
  /**
   * Report / block: the "⋯" on the name row and the two text buttons at the end. Absent on a
   * person's own profile (the editor preview): then none of them.
   */
  safety?: { onMore: () => void; onReport: () => void; onBlock: () => void };
  /** Tells the Discover header when the content has scrolled (for its hairline). */
  onScrolledChange?: (scrolled: boolean) => void;
  /** Turns on the Like buttons of photos and answers. Absent on a plain profile (nothing to like). */
  onLikeTarget?: (target: LikeTarget) => void;
  /** Turns on the floating action buttons. */
  actions?: StoryActions;
}

const PHOTO_ASPECT_RATIO = 0.8;
const SKELETON_HEIGHT = 96;

/** A photo as a rounded card on the warm surface; its radius sits one padding inside the card's (24 - 8). */
function PhotoCard({ children }: { children: React.ReactNode }) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      testID="story-card"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space.xs,
      }}
    >
      {children}
    </View>
  );
}

/**
 * One person as a story: a photo-first hero (name, age, verified, intention), one row of vitals (or,
 * with fewer than three, one meta line on the hero), the "You two" card, bio, then photo and prompt
 * cards in turn, the Basics, Lifestyle, interest, values and causes cards, the photos that found no
 * prompt, a few facts and, last, report and block.
 * Shared by Discover and the public profile; the like affordances and the floating action buttons
 * only appear when the caller passes the handlers.
 */
export function ProfileStory({
  profile,
  reasons,
  detailLoading = false,
  safety,
  onScrolledChange,
  onLikeTarget,
  actions,
}: Props) {
  const { radius, colors, space } = useTheme();
  const { height } = useWindowDimensions();
  const sections = useMemo(() => buildStorySections(profile), [profile]);
  const facts = useMemo(() => buildFacts(profile), [profile]);
  const vitals = useMemo(
    () => buildVitals(profile.details, profile.distanceKm),
    [profile],
  );
  const view = useMemo(() => buildDetailsView(profile.details, genderLabel(profile.gender)), [profile]);
  // The vitals row already shows these; the cards keep the rest.
  const basics = useMemo(() => {
    const rest = view.basics.filter((c) => !VITAL_DETAIL_KEYS.has(c.key));
    // Gender never stands alone under a "Basics" header.
    return rest.every((c) => c.key === 'gender') ? [] : rest;
  }, [view]);
  const lifestyle = useMemo(() => view.lifestyle.filter((c) => !VITAL_DETAIL_KEYS.has(c.key)), [view]);
  const showVitalsRow = vitals.length >= MIN_VITALS_FOR_ROW;
  const metaLine = useMemo(() => (showVitalsRow ? null : vitalsMetaLine(vitals)), [showVitalsRow, vitals]);
  // The hero badge already says what they are looking for: the card must not say it again.
  const together = useMemo(() => youTwo(reasons, Boolean(profile.datingMode)), [reasons, profile.datingMode]);
  const showSkeleton = useAfterDelay(detailLoading);
  const name = profile.displayName;
  /** The measured height of the story area (below the header, above the tab bar): the hero never reaches the buttons. */
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const scrolled = useRef(false);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!onScrolledChange) return;
    const next = event.nativeEvent.contentOffset.y > 1;
    if (next === scrolled.current) return;
    scrolled.current = next;
    onScrolledChange(next);
  };
  const onViewportLayout = (event: LayoutChangeEvent) => setViewportHeight(Math.round(event.nativeEvent.layout.height));

  const renderItem = (item: StoryItem) => {
    switch (item.kind) {
      case 'photo': {
        const { photo, position } = item;
        const label = t('discover.story.photoLabel', { name, position });
        return (
          <PhotoCard key={`photo-${position}`}>
            <StoryPhoto
              url={photo.url}
              label={label}
              likeLabel={t('discover.story.likePhoto', { position, total: profile.photos.length })}
              onLike={
                onLikeTarget && photo.id
                  ? () => onLikeTarget({ kind: 'photo', id: photo.id as string, url: photo.url, label, position })
                  : undefined
              }
              style={{ aspectRatio: PHOTO_ASPECT_RATIO, borderRadius: radius.md }}
            />
          </PhotoCard>
        );
      }
      case 'prompt':
        return (
          <StoryPrompt
            key={`prompt-${item.prompt.id}`}
            prompt={item.prompt}
            onLike={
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
            onLike={
              onLikeTarget
                ? () => onLikeTarget({ kind: 'voice', id: item.prompt.id, question: item.prompt.prompt.text })
                : undefined
            }
          />
        );
    }
  };

  const renderItems = (items: readonly StoryItem[]) =>
    items.map((item) => (
      <View key={itemKey(item)} style={{ marginBottom: space.lg }}>
        {renderItem(item)}
      </View>
    ));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} onLayout={actions ? onViewportLayout : undefined}>
      <ScrollView
        testID="profile-story"
        contentContainerStyle={{ paddingBottom: actions ? ACTION_CLEARANCE : space.xxl }}
        showsVerticalScrollIndicator={false}
        onScroll={onScrolledChange ? onScroll : undefined}
        scrollEventThrottle={16}
      >
        <StoryHero
          profile={profile}
          height={heroHeightFor(height, viewportHeight, Boolean(actions))}
          onMore={safety?.onMore}
          metaLine={metaLine}
        />
        {showVitalsRow ? <VitalsRow name={name} vitals={vitals} /> : null}
        <View style={{ paddingHorizontal: screenGutter, paddingTop: space.lg }}>
          {together.chips.length > 0 || together.lines.length > 0 ? (
            <View style={{ marginBottom: space.lg }}>
              <YouTwoCard {...together} />
            </View>
          ) : null}
          {profile.bio ? (
            <View
              testID="bio-card"
              style={{
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: radius.lg,
                padding: space.md,
                marginBottom: space.lg,
              }}
            >
              <Text variant="body">{profile.bio}</Text>
            </View>
          ) : null}
          {renderItems(sections.inline)}
          {detailLoading && showSkeleton ? (
            <View accessible accessibilityLabel={t('discover.story.loadingMore', { name })}>
              <View style={{ marginBottom: space.lg }}>
                <Skeleton height={SKELETON_HEIGHT} />
              </View>
              <Skeleton height={SKELETON_HEIGHT} />
            </View>
          ) : null}
          <AboutGroups basics={basics} lifestyle={lifestyle} />
          <InterestsSection interests={view.interests} favorite={view.favoriteInterest} />
          <ChipSection title={t('detailsView.values')} icon="values" items={view.values} />
          <ChipSection title={t('detailsView.causes')} icon="causes" items={view.causes} />
          {renderItems(sections.trailing)}
          <FactsChips facts={facts} />
          {safety ? <ProfileEndActions name={name} onReport={safety.onReport} onBlock={safety.onBlock} /> : null}
        </View>
      </ScrollView>

      {actions ? <StoryActionBar name={name} {...actions} /> : null}
    </View>
  );
}

const itemKey = (item: StoryItem): string =>
  item.kind === 'photo' ? `photo-${item.position}` : `${item.kind}-${item.prompt.id}`;
