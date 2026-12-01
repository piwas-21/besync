import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LikeContent } from '../../api/discover';
import { chatApi } from '../../api/chat';
import { isProfilePaused, isYourTurnLimit } from '../../api/apiError';
import { syncSignalApi, type SyncSignalItem } from '../../api/syncSignal';
import { Card, EmptyState, Text, screenGutter, useTheme, useToast } from '../../design';
import { t, tp } from '../../i18n';
import { mapSyncSignalError } from '../../utils/syncSignal';
import { PausedNotice } from '../pause/PausedNotice';
import { SyncSignalModal } from '../../components/SyncSignalModal';
import { BannerStack } from './BannerStack';
import { CoachMark } from './CoachMark';
import { DeckSkeleton } from './DeckSkeleton';
import { DiscoverHeader } from './DiscoverHeader';
import { LikeSheet } from './LikeSheet';
import { MatchMoment } from './MatchMoment';
import { cardEntering } from './cardTransition';
import { useAfterDelay } from './useAfterDelay';
import { ProfileStory } from './ProfileStory';
import { SafetySheet } from '../safety/SafetySheet';
import { TodayDone } from './TodayDone';
import { UndoPassToast } from './UndoPassToast';
import { YourTurnLimitSheet } from './YourTurnLimitSheet';
import { toStoryProfile } from './storyModel';
import { useDiscoverDeck } from './useDiscoverDeck';
import { useCoachTips } from './useCoachTips';
import { useProfileSafety } from './useProfileSafety';
import { useViewer } from './useViewerContext';
import { publishLikeAllowance } from '../profile/likeAllowance';
import { whyYouTwo } from './whyYouTwo';
import { ACTION_BOTTOM, ACTION_SIZE, SIGNAL_SIZE } from './layout';
import { sameLikeTarget, type LikeTarget } from './likeTarget';
import { useAuth } from '../../contexts/AuthContext';
import type { EditorAnchor } from '../editProfile/editor/anchors';
import { DiscoverFilterSheet } from './filters/DiscoverFilterSheet';
import { activeFilterCount, draftToOverrides, mergeFilters } from './filters/model';
import { dropPrefs, pausedPrefs } from './filters/premiumAccess';
import type { FilterDraft, PrefKey } from './filters/types';
import { useDiscoverFilters } from './filters/useDiscoverFilters';

interface Limit {
  count: number;
  cap: number;
}

/** A like that was refused while paused: its notes come back when the same like is opened again. */
interface LikeDraft {
  profileId: string;
  target: LikeTarget;
  note: string;
  privateNote: string;
}

const BANNER_GAP = 64;
/** The Sync Signal button's top edge, measured from the bottom of the story: the tip's arrow points at it. */
const SIGNAL_TIP_OFFSET = ACTION_BOTTOM + (ACTION_SIZE + SIGNAL_SIZE) / 2 + 4;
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
  const [openingChat, setOpeningChat] = useState(false);
  const toast = useToast();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const userId = user?.id ? String(user.id) : undefined;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  const [likeTarget, setLikeTarget] = useState<LikeTarget | null>(null);
  const [limit, setLimit] = useState<Limit | null>(null);
  const [signalOpen, setSignalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pausedNotice, setPausedNotice] = useState(false);
  const [draft, setDraft] = useState<LikeDraft | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  /** The pass that can be taken back from the toast; seq restarts its five seconds on every pass. */
  const [undoOffer, setUndoOffer] = useState<{ seq: number; name: string } | null>(null);
  const undoSeq = useRef(0);
  /** The measured header height: the likes-left tip points at the line under the title. */
  const [headerHeight, setHeaderHeight] = useState(0);
  const onHeaderLayout = useCallback(
    (event: LayoutChangeEvent) => setHeaderHeight(Math.round(event.nativeEvent.layout.height)),
    [],
  );

  // The filters in effect: the server's answer over the person's own overrides.
  // Without Premium the Premium values stay saved but are not in effect: the view reads what is sent.
  const filterView = useMemo(
    () => mergeFilters(filters.feedParams, deck.feedFilters),
    [filters.feedParams, deck.feedFilters],
  );
  const pausedKeys = useMemo(() => pausedPrefs(filters.overrides, filters.access), [filters.overrides, filters.access]);
  const filterCount = activeFilterCount(filterView);
  const { apply: applyFilters, reset: resetFilters } = filters;
  const onApplyFilters = useCallback(
    (draft: FilterDraft, cleared: readonly PrefKey[]) => {
      setFiltersOpen(false);
      // Paused Premium values stay saved unless the person removed them (then the server is told to clear them).
      const keep = pausedKeys.filter((key) => !cleared.includes(key));
      applyFilters(dropPrefs(draftToOverrides(filters.overrides, filterView, draft, keep), cleared), cleared);
    },
    [applyFilters, filters.overrides, filterView, pausedKeys],
  );
  const onResetFilters = useCallback(() => {
    setFiltersOpen(false);
    resetFilters();
  }, [resetFilters]);
  // "Add yours first": the filter sheet closes and the profile editor opens at that field (T-204 link).
  const onAddFilterField = useCallback(
    (anchor: EditorAnchor | undefined) => {
      setFiltersOpen(false);
      navigation.navigate('EditProfile', { mode: 'edit', ...(anchor ? { focus: anchor } : {}) });
    },
    [navigation],
  );
  // "See Premium": the filter sheet closes first, then the Premium screen opens.
  const onOpenPremiumFromFilters = useCallback(() => {
    setFiltersOpen(false);
    navigation.navigate('Premium');
  }, [navigation]);
  const { refreshAccess } = filters;
  // Who has Premium is asked again each time the sheet opens (a purchase or a lapse changes it).
  const openFilters = useCallback(() => {
    refreshAccess();
    setFiltersOpen(true);
  }, [refreshAccess]);
  const filterSheet = !filtersOpen ? null : (
    <DiscoverFilterSheet
      visible={filtersOpen}
      view={filterView}
      overrides={filters.overrides}
      canReset={Object.keys(filters.overrides).length > 0}
      movedNotice={filters.movedNotice}
      onNoticeShown={filters.acknowledgeMoved}
      onAddField={onAddFilterField}
      onClose={() => setFiltersOpen(false)}
      onApply={onApplyFilters}
      onReset={onResetFilters}
      access={filters.access}
      pausedKeys={pausedKeys}
      onOpenPremium={onOpenPremiumFromFilters}
    />
  );

  const { current, detail, like } = deck;
  // Hide = the deck's own pass, with its Undo toast (also what the Pass button runs).
  const passCurrent = useCallback(() => {
    if (!current) return;
    deck.pass(current);
    setUndoOffer({ seq: ++undoSeq.current, name: current.displayName });
  }, [current, deck]);
  const safety = useProfileSafety(current?.id ?? '', current?.displayName ?? '', { onHide: passCurrent });
  const story = useMemo(() => (current ? toStoryProfile(current, detail) : null), [current, detail]);
  const prefill =
    draft && current && likeTarget && draft.profileId === current.id && sameLikeTarget(draft.target, likeTarget)
      ? draft
      : null;
  const reasons = useMemo(() => (story ? whyYouTwo(viewer, story) : []), [viewer, story]);

  // The draft belongs to one card: a different card starts empty.
  const currentId = current?.id;
  useEffect(() => setScrolled(false), [currentId]);
  useEffect(() => {
    if (currentId) cardShown.current = true;
  }, [currentId]);
  useEffect(() => {
    setDraft((previous) => (previous && previous.profileId !== currentId ? null : previous));
  }, [currentId]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const openChats = useCallback(() => {
    setLimit(null);
    navigation.navigate('Main', { screen: 'Chat' });
  }, [navigation]);

  const submitLike = useCallback(
    async (content: LikeContent): Promise<string | null> => {
      if (!current) return t('discover.deck.sendFailed');
      const outcome = await like(current, content);
      if (outcome.kind === 'failed') return t('discover.deck.sendFailed');
      const sentFrom = likeTarget;
      setLikeTarget(null);
      if (outcome.kind === 'paused') {
        // The card stays and the notice offers Resume. The sheet closes (it would cover the
        // notice), so the notes are kept for when the same like is opened again.
        setPausedNotice(true);
        if (sentFrom) {
          setDraft({
            profileId: current.id,
            target: sentFrom,
            note: content.note ?? '',
            privateNote: content.privateNote ?? '',
          });
        }
        return null;
      }
      // Sent, or the person is gone: nothing to keep. (The your-turn limit keeps an existing draft.)
      if (outcome.kind !== 'yourTurnLimit') setDraft(null);
      if (outcome.kind === 'unavailable') setNotice(t('discover.deck.gone'));
      if (outcome.kind === 'yourTurnLimit') setLimit({ count: outcome.count, cap: outcome.cap });
      return null;
    },
    [current, like, likeTarget],
  );

  /** The comment from the like sheet, sent as a Sync Signal (its own daily limit; the card goes on success). */
  const submitSignal = useCallback(
    async (message: string, item?: SyncSignalItem): Promise<string | null> => {
      if (!current) return t('discover.deck.sendFailed');
      try {
        await syncSignalApi.send(current.id, message, item);
      } catch (err) {
        const limitFound = isYourTurnLimit(err);
        if (limitFound) {
          setLikeTarget(null);
          setLimit(limitFound);
          return null;
        }
        if (isProfilePaused(err)) {
          setLikeTarget(null);
          setPausedNotice(true);
          return null;
        }
        const info = mapSyncSignalError(err);
        if (info.action === 'removeProfile') {
          setLikeTarget(null);
          setNotice(t('discover.deck.gone'));
          deck.removeProfile(current.id);
          return null;
        }
        return info.message;
      }
      setLikeTarget(null);
      setDraft(null);
      // The signal made no Like row; drop the card so a second send (409) is not possible from the deck.
      deck.removeProfile(current.id);
      toast.show({ message: t('discover.signal.sent', { name: current.displayName }), tone: 'success' });
      return null;
    },
    [current, deck, toast],
  );

  const { match, dismissMatch } = deck;
  /** "Say hi": open the chat the match made (it is created once, so this is safe to repeat). */
  const sayHi = useCallback(async () => {
    if (!match || openingChat) return;
    setOpeningChat(true);
    let conversationId: string | null = null;
    try {
      if (match.matchId) conversationId = (await chatApi.createConversation(match.matchId)).conversationId;
    } catch {
      // Falls back to the chat list below.
    }
    if (!mounted.current) return;
    setOpeningChat(false);
    dismissMatch();
    if (conversationId) {
      navigation.navigate('ChatThread', {
        conversationId,
        otherUserId: match.userId,
        otherUserName: match.name,
        otherUserPhotoUrl: match.photoUrl,
      });
    } else {
      navigation.navigate('Main', { screen: 'Chat' });
    }
  }, [match, openingChat, dismissMatch, navigation]);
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

  const { undo, canUndo } = deck;
  const onUndo = useCallback(async (offerName: string) => {
    setUndoBusy(true);
    const outcome = await undo();
    if (mounted.current) setUndoBusy(false);
    if (outcome.kind === 'restored') setUndoOffer(null);
    else if (outcome.kind === 'unavailable') toast.show({ message: t('discover.undo.gone') });
    else if (outcome.kind === 'failed') {
      toast.show({ message: t('discover.undo.failed'), tone: 'error' });
      // Bring the Undo button back for a fresh five seconds so the person can try again, also when
      // the window ran out while the request was in flight.
      setUndoOffer({ name: offerName, seq: ++undoSeq.current });
    }
  }, [undo, toast]);

  const undoToast =
    canUndo && undoOffer
      ? {
          name: undoOffer.name,
          seq: undoOffer.seq,
          onUndo: () => void onUndo(undoOffer.name),
          onExpire: () => setUndoOffer(null),
          busy: undoBusy,
        }
      : null;
  const hasAllowance = deck.dailyLimit > 0;
  // At most one first-use tip at a time, never while a sheet or the match moment is up.
  const tip = useCoachTips(userId, deck.dailyLimit);
  const overlayOpen = likeTarget !== null || signalOpen || filtersOpen || limit !== null || deck.match !== null;
  const { status: deckStatus, remainingPicks, dailyLimit } = deck;
  useEffect(() => {
    // The Profile tab shows today's likes left; Discover is the one place that learns it.
    if (userId && deckStatus === 'ready' && dailyLimit > 0) {
      publishLikeAllowance({ userId, remaining: remainingPicks, limit: dailyLimit });
    }
  }, [userId, deckStatus, remainingPicks, dailyLimit]);
  const likesLeft = hasAllowance
    ? deck.remainingPicks > 0
      ? tp('discover.header.likesLeft', deck.remainingPicks)
      : t('discover.header.noLikesLeft')
    : undefined;
  const header = (
    <View onLayout={onHeaderLayout}>
    <DiscoverHeader
      title={t('discover.header.title')}
      subtitle={likesLeft}
      insetTop={insets.top}
      filterCount={filterCount}
      filterLabel={
        filterCount > 0 ? t('discover.filters.button.a11yActive', { count: filterCount }) : t('discover.filters.button.a11y')
      }
      onFilters={openFilters}
      scrolled={scrolled}
    />
    </View>
  );

  const showBanners = Boolean(notice) || pausedNotice;
  const banners = showBanners ? (
    <BannerStack top={insets.top + BANNER_GAP}>
      {notice ? (
        <View pointerEvents="none" testID="gone-notice">
          <Card padding="md" accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text variant="callout" style={{ textAlign: 'center' }}>
              {notice}
            </Text>
          </Card>
        </View>
      ) : null}
      {pausedNotice ? <PausedNotice onDone={() => setPausedNotice(false)} /> : null}
    </BannerStack>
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
          <View style={{ flex: 1, justifyContent: 'center' }} testID="filtered-empty">
            <EmptyState
              title={t('discover.filters.empty.title')}
              body={t('discover.filters.empty.body')}
              primaryAction={{ label: t('discover.filters.empty.adjust'), onPress: openFilters }}
            />
          </View>
        ) : (
          <TodayDone
            dailyLimit={deck.dailyLimit}
            remainingPicks={deck.remainingPicks}
            onOpenChats={() => navigation.navigate('Main', { screen: 'Chat' })}
            onOpenPremium={() => navigation.navigate('Premium')}
          />
        )}
        {undoToast ? (
          <View
            pointerEvents="box-none"
            style={{ position: 'absolute', left: screenGutter, right: screenGutter, bottom: insets.bottom + ACTION_BOTTOM }}
          >
            <UndoPassToast {...undoToast} />
          </View>
        ) : null}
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
        <CoachMark
          key={tip.kind}
          anchor={tip.kind === 'likes' ? 'header' : 'signal'}
          text={tip.text}
          dismissLabel={t('discover.hint.dismiss')}
          onDismiss={tip.dismiss}
          offset={tip.kind === 'likes' ? Math.max(0, headerHeight - space.xs) : SIGNAL_TIP_OFFSET}
        />
      ) : null}

      {banners}

      {filterSheet}

      <LikeSheet
        visible={likeTarget !== null}
        target={likeTarget}
        name={current.displayName}
        onClose={(notes) => {
          // Closed without sending: edits to a prefilled draft stay (an emptied one is dropped).
          if (prefill && current && likeTarget) {
            setDraft(
              notes.note || notes.privateNote
                ? { profileId: current.id, target: likeTarget, note: notes.note, privateNote: notes.privateNote }
                : null,
            );
          }
          setLikeTarget(null);
        }}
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

      <SyncSignalModal
        visible={signalOpen}
        onClose={() => setSignalOpen(false)}
        onSent={() => {
          setSignalOpen(false);
          // Drop the profile so a second send (409) is not possible from the deck.
          deck.removeProfile(current.id);
          toast.show({ message: t('discover.signal.sent', { name: current.displayName }), tone: 'success' });
        }}
        onProfileUnavailable={() => {
          setSignalOpen(false);
          setNotice(t('discover.deck.gone'));
          deck.removeProfile(current.id);
        }}
        onYourTurnLimit={(found) => {
          setSignalOpen(false);
          setLimit(found);
        }}
        onProfilePaused={() => {
          // The card stays: nothing was sent, so nothing is removed.
          setSignalOpen(false);
          setPausedNotice(true);
        }}
        onOpenPremium={() => {
          setSignalOpen(false);
          navigation.navigate('Premium');
        }}
        onOpenVerification={() => {
          setSignalOpen(false);
          navigation.navigate('Verification');
        }}
        targetUserId={current.id}
        targetUserName={current.displayName}
      />
    </View>
  );
}
