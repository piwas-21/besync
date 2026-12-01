import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LikeContent } from '../../api/discover';
import { syncSignalApi } from '../../api/syncSignal';
import { Card, EmptyState, Skeleton, Text, screenGutter, useTheme, useToast } from '../../design';
import { t, tp } from '../../i18n';
import { PausedNotice } from '../pause/PausedNotice';
import { SyncSignalModal } from '../../components/SyncSignalModal';
import { BannerStack } from './BannerStack';
import { DiscoverHeader } from './DiscoverHeader';
import { LikeSheet } from './LikeSheet';
import { ProfileStory } from './ProfileStory';
import { SafetyOverflowSheet } from './SafetyOverflowSheet';
import { TodayDone } from './TodayDone';
import { UndoPassToast } from './UndoPassToast';
import { YourTurnLimitSheet } from './YourTurnLimitSheet';
import { toStoryProfile } from './storyModel';
import { useDiscoverDeck } from './useDiscoverDeck';
import { useFirstUseHint } from './useFirstUseHint';
import { useProfileSafety } from './useProfileSafety';
import { useViewer } from './useViewerContext';
import { CompletenessNudge } from '../completeness/NudgeCard';
import { useNudgeDismissals } from '../completeness/useNudgeDismissals';
import { whyYouTwo } from './whyYouTwo';
import { sameLikeTarget, type LikeTarget } from './likeTarget';
import { useAuth } from '../../contexts/AuthContext';
import type { EditorAnchor } from '../editProfile/editor/anchors';
import { DiscoverFilterSheet } from './filters/DiscoverFilterSheet';
import { activeFilterCount, clearsVaultList, draftToOverrides, mergeFilters } from './filters/model';
import { loadVaultHint } from './filters/vaultHint';
import type { FilterDraft } from './filters/types';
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

const MATCH_BANNER_GAP = 64;
const NOTICE_MS = 4000;
const HERO_PLACEHOLDER_RATIO = 0.55;

/** The discovery deck: one person at a time as a story, with like, pass and Sync Signal. */
export function DiscoverDeck() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { colors, radius, space } = useTheme();
  const { user } = useAuth();
  const filters = useDiscoverFilters(user?.id ? String(user.id) : undefined);
  const deck = useDiscoverDeck({ filters: filters.overrides, ready: filters.ready });
  const { context: viewer, completeness } = useViewer();
  const nudgeDismissals = useNudgeDismissals();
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
  /** Counts apply/reset presses: a slower older apply (Vault fetch) must not undo a newer one. */
  const applySeq = useRef(0);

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
  /** Free Sync Signals a day (1 free, 5 Premium) from the server; null when it could not be read. */
  const [signalLimit, setSignalLimit] = useState<number | null | undefined>(undefined);
  const todayTip = useFirstUseHint('today', userId);
  const signalHint = useFirstUseHint('signal', userId);
  const signalHintVisible = signalHint.visible;
  useEffect(() => {
    setSignalLimit(undefined);
  }, [userId]);
  useEffect(() => {
    if (!signalHintVisible) return undefined;
    let active = true;
    syncSignalApi
      .getRemaining()
      .then((r) => active && setSignalLimit(r.dailyLimit > 0 ? r.dailyLimit : null))
      .catch(() => active && setSignalLimit(null));
    return () => {
      active = false;
    };
  }, [signalHintVisible, userId]);

  // The filters in effect: the server's answer (Vault merged in) over the person's own overrides.
  const filterView = useMemo(
    () => mergeFilters(filters.overrides, deck.feedFilters),
    [filters.overrides, deck.feedFilters],
  );
  const filterCount = activeFilterCount(filterView);
  const { apply: applyFilters, reset: resetFilters } = filters;
  const onApplyFilters = useCallback(
    async (draft: FilterDraft) => {
      setFiltersOpen(false);
      const seq = ++applySeq.current;
      const startedFor = userIdRef.current;
      // Only a cleared intention/smoking list needs the real Vault state (ANY or drop the override).
      const vault = clearsVaultList(filterView, draft) ? await loadVaultHint() : null;
      // Stale (a newer apply or reset came in), unmounted or another user: saving would write the wrong thing.
      if (seq !== applySeq.current || !mounted.current || userIdRef.current !== startedFor) return;
      applyFilters(draftToOverrides(filters.overrides, filterView, draft, vault));
    },
    [applyFilters, filters.overrides, filterView],
  );
  const onResetFilters = useCallback(() => {
    setFiltersOpen(false);
    applySeq.current += 1;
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
  const openFilters = useCallback(() => setFiltersOpen(true), []);
  const filterSheet = !filtersOpen ? null : (
    <DiscoverFilterSheet
      visible={filtersOpen}
      view={filterView}
      overrides={filters.overrides}
      canReset={Object.keys(filters.overrides).length > 0}
      onAddField={onAddFilterField}
      onClose={() => setFiltersOpen(false)}
      onApply={onApplyFilters}
      onReset={onResetFilters}
    />
  );

  const { current, detail, like } = deck;
  const safety = useProfileSafety(current?.id ?? '', current?.displayName ?? '');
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
  const likesLeft = hasAllowance
    ? deck.remainingPicks > 0
      ? tp('discover.header.likesLeft', deck.remainingPicks)
      : t('discover.header.noLikesLeft')
    : undefined;
  const headerTip = todayTip.visible && hasAllowance
    ? { text: t('discover.deck.todayTip', { total: deck.dailyLimit }), dismissLabel: t('discover.hint.dismiss'), onDismiss: todayTip.dismiss }
    : null;
  const header = (
    <DiscoverHeader
      title={t('discover.header.title')}
      subtitle={likesLeft}
      tip={headerTip}
      insetTop={insets.top}
      filterCount={filterCount}
      filterLabel={
        filterCount > 0 ? t('discover.filters.button.a11yActive', { count: filterCount }) : t('discover.filters.button.a11y')
      }
      onFilters={openFilters}
      scrolled={scrolled}
    />
  );
  const signalHintBar =
    signalHint.visible && signalLimit !== undefined
      ? {
          text:
            signalLimit === null
              ? t('discover.hint.signalPlain')
              : t('discover.hint.signal', { limit: signalLimit }),
          dismissLabel: t('discover.hint.dismiss'),
          onDismiss: signalHint.dismiss,
        }
      : null;

  const showBanners = Boolean(deck.matchName) || Boolean(notice) || pausedNotice;
  const banners = showBanners ? (
    <BannerStack top={insets.top + MATCH_BANNER_GAP}>
      {deck.matchName ? (
        <View pointerEvents="none" testID="match-banner">
          <Card tone="trust" padding="md" accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text variant="headline" color="onTrustSoft" style={{ textAlign: 'center' }}>
              {t('discover.deck.match', { name: deck.matchName })}
            </Text>
          </Card>
        </View>
      ) : null}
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
        <Skeleton height={Math.round(height * HERO_PLACEHOLDER_RATIO)} />
        <View style={{ padding: screenGutter }}>
          <Skeleton height={space.xl} width="60%" />
        </View>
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
            style={{
              position: 'absolute',
              left: screenGutter,
              right: screenGutter,
              bottom: insets.bottom + space.lg,
              paddingLeft: space.md,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            }}
          >
            <UndoPassToast {...undoToast} />
          </View>
        ) : null}
        {banners}
        {filterSheet}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      {/* Outside the story on purpose: it is about you, not part of their profile. */}
      <CompletenessNudge completeness={completeness} {...nudgeDismissals} compact />
      <ProfileStory
        key={current.id}
        profile={story}
        reasons={reasons}
        detailLoading={deck.detailLoading}
        safety={safety.story}
        onScrolledChange={setScrolled}
        onLikeTarget={setLikeTarget}
        actions={{
          onPass: () => {
            deck.pass(current);
            setUndoOffer({ seq: ++undoSeq.current, name: current.displayName });
            if (todayTip.visible) todayTip.dismiss();
          },
          onLike: () => setLikeTarget({ kind: 'profile' }),
          onSignal: () => {
            if (signalHint.visible) signalHint.dismiss();
            setSignalOpen(true);
          },
          undo: undoToast,
          hint: signalHintBar,
        }}
      />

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
        prefill={prefill}
      />

      <YourTurnLimitSheet
        visible={limit !== null}
        count={limit?.count ?? 0}
        cap={limit?.cap ?? 0}
        onClose={() => setLimit(null)}
        onOpenChats={openChats}
      />

      <SafetyOverflowSheet {...safety.sheet} />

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
