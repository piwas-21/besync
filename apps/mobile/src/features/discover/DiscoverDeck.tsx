import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState, useTheme } from '../../design';
import { t } from '../../i18n';
import { DeckBanners } from './DeckBanners';
import { DeckCoachTip, DeckUndoToast, FilteredEmpty } from './DeckParts';
import { DeckSignalModal } from './DeckSignalModal';
import { DeckSkeleton } from './DeckSkeleton';
import { DiscoverHeader } from './DiscoverHeader';
import { LikeSheet } from './LikeSheet';
import { MatchMoment } from './MatchMoment';
import { cardEntering } from './cardTransition';
import { useAfterDelay } from './useAfterDelay';
import { ProfileStory } from './ProfileStory';
import { SafetySheet } from '../safety/SafetySheet';
import { TodayDone } from './TodayDone';
import { YourTurnLimitSheet } from './YourTurnLimitSheet';
import { toStoryProfile } from './storyModel';
import { useDiscoverDeck } from './useDiscoverDeck';
import { useCoachTips } from './useCoachTips';
import { useDeckPass } from './useDeckPass';
import { useViewer } from './useViewerContext';
import { whyYouTwo } from './whyYouTwo';
import { useAuth } from '../../contexts/AuthContext';
import { filterButtonLabel, likesLeftLabel } from './deckLabels';
import { useDeckFilterSheet } from './useDeckFilterSheet';
import { useDeckLikeActions } from './useDeckLikeActions';
import { useLikeAllowancePublish } from './useLikeAllowancePublish';
import { useSayHi } from './useSayHi';
import { useDiscoverFilters } from './filters/useDiscoverFilters';

const BANNER_GAP = 64;
const NOTICE_MS = 4000;

/** The discovery deck: one person at a time as a story, with like, pass and Sync Signal. */
export function DiscoverDeck() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { colors, space, reduceMotion } = useTheme();
  const { user } = useAuth();
  const filters = useDiscoverFilters(user?.id ? String(user.id) : undefined);
  const deck = useDiscoverDeck({ filters: filters.feedParams, ready: filters.ready });
  const { context: viewer, photoUrl: myPhotoUrl } = useViewer();
  const showSkeleton = useAfterDelay(deck.status === 'loading');
  /** The first card arrives without a transition; every later one springs in (a cross-fade under Reduce Motion). */
  const cardShown = useRef(false);
  const { match, dismissMatch } = deck;
  const { sayHi, openingChat } = useSayHi(match, dismissMatch, navigation);
  const userId = user?.id ? String(user.id) : undefined;

  const [signalOpen, setSignalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pausedNotice, setPausedNotice] = useState(false);
  /** The measured header height: the likes-left tip points at the line under the title. */
  const [headerHeight, setHeaderHeight] = useState(0);
  const onHeaderLayout = useCallback(
    (event: LayoutChangeEvent) => setHeaderHeight(Math.round(event.nativeEvent.layout.height)),
    [],
  );
  const { filtersOpen, filterCount, openFilters, filterSheet } = useDeckFilterSheet(filters, deck.feedFilters, navigation);

  const { current, detail, like } = deck;
  const { passCurrent, undoToast, safety } = useDeckPass(deck, current);
  const story = useMemo(() => (current ? toStoryProfile(current, detail) : null), [current, detail]);
  const { likeTarget, setLikeTarget, limit, setLimit, prefill, submitLike, submitSignal, onLikeClose } =
    useDeckLikeActions({ current, like, removeProfile: deck.removeProfile, setNotice, setPausedNotice });
  const reasons = useMemo(() => (story ? whyYouTwo(viewer, story) : []), [viewer, story]);

  const currentId = current?.id;
  useEffect(() => setScrolled(false), [currentId]);
  useEffect(() => {
    if (currentId) cardShown.current = true;
  }, [currentId]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const openChats = useCallback(() => {
    setLimit(null);
    navigation.navigate('Main', { screen: 'Chat' });
  }, [navigation, setLimit]);

  const matchMoment = (
    <MatchMoment
      match={match}
      meId={userId}
      myPhotoUrl={myPhotoUrl}
      onSayHi={() => void sayHi()}
      onKeepLooking={dismissMatch}
      busy={openingChat}
    />
  );

  // At most one first-use tip at a time, never while a sheet or the match moment is up.
  const tip = useCoachTips(userId, deck.dailyLimit);
  const overlayOpen = likeTarget !== null || signalOpen || filtersOpen || limit !== null || deck.match !== null;
  const { status: deckStatus, remainingPicks, dailyLimit } = deck;
  useLikeAllowancePublish(userId, deckStatus, remainingPicks, dailyLimit);
  const header = (
    <View onLayout={onHeaderLayout}>
      <DiscoverHeader
        title={t('discover.header.title')}
        subtitle={likesLeftLabel(dailyLimit > 0, remainingPicks)}
        insetTop={insets.top}
        filterCount={filterCount}
        filterLabel={filterButtonLabel(filterCount)}
        onFilters={openFilters}
        scrolled={scrolled}
      />
    </View>
  );

  const banners =
    notice || pausedNotice ? (
      <DeckBanners
        top={insets.top + BANNER_GAP}
        notice={notice}
        pausedNotice={pausedNotice}
        onPausedDone={() => setPausedNotice(false)}
      />
    ) : null;

  if (deck.status === 'loading') {
    return (
      <View
        accessible
        accessibilityLabel={t('discover.deck.finding')}
        style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + space.xs }}
      >
        {/* Only after 300 ms: a fast load never flashes a skeleton. */}
        {showSkeleton ? <DeckSkeleton /> : null}
      </View>
    );
  }

  if (deck.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <EmptyState
          title={t('discover.deck.errorTitle')}
          body={t('discover.loadFailed.body')}
          primaryAction={{ label: t('discover.tryAgain'), onPress: () => void deck.reload() }}
          secondaryAction={
            filterCount > 0 ? { label: t('discover.filters.empty.adjust'), onPress: openFilters } : undefined
          }
        />
        {filterSheet}
      </View>
    );
  }

  if (deck.done || !current || !story) {
    // Nobody came back, none seen yet and filters narrow the deck: say so, never "that's today's set".
    const filteredEmpty = filterCount > 0 && deck.seen === 0 && deck.remainingPicks > 0;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {header}
        {filteredEmpty ? (
          <FilteredEmpty onAdjust={openFilters} />
        ) : (
          <TodayDone
            dailyLimit={deck.dailyLimit}
            remainingPicks={deck.remainingPicks}
            onOpenChats={() => navigation.navigate('Main', { screen: 'Chat' })}
            onOpenPremium={() => navigation.navigate('Premium')}
          />
        )}
        {undoToast ? <DeckUndoToast undo={undoToast} bottomInset={insets.bottom} /> : null}
        {banners}
        {filterSheet}
        {matchMoment}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <Animated.View
        key={current.id}
        style={{ flex: 1 }}
        entering={cardShown.current ? cardEntering(reduceMotion) : undefined}
      >
        <ProfileStory
          profile={story}
          reasons={reasons}
          detailLoading={deck.detailLoading}
          safety={{ onMore: safety.open }}
          onScrolledChange={setScrolled}
          onLikeTarget={setLikeTarget}
          actions={{
            onPass: passCurrent,
            onLike: () => setLikeTarget({ kind: 'profile' }),
            onSignal: () => setSignalOpen(true),
            undo: undoToast,
          }}
        />
      </Animated.View>

      {tip && !overlayOpen ? (
        <DeckCoachTip key={tip.kind} tip={tip} headerHeight={headerHeight} />
      ) : null}

      {banners}

      {filterSheet}

      <LikeSheet
        visible={likeTarget !== null}
        target={likeTarget}
        name={current.displayName}
        onClose={onLikeClose}
        onSubmit={submitLike}
        onSubmitSignal={submitSignal}
        prefill={prefill}
      />

      {matchMoment}

      <YourTurnLimitSheet
        visible={limit !== null}
        count={limit?.count ?? 0}
        cap={limit?.cap ?? 0}
        onClose={() => setLimit(null)}
        onOpenChats={openChats}
      />

      <SafetySheet {...safety.sheetProps} onOpenSafetyTips={() => navigation.navigate('HelpSafety')} />

      <DeckSignalModal
        navigation={navigation}
        visible={signalOpen}
        profile={current}
        onClose={() => setSignalOpen(false)}
        removeProfile={deck.removeProfile}
        setNotice={setNotice}
        setPausedNotice={setPausedNotice}
        setLimit={setLimit}
      />
    </View>
  );
}
