import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LikeContent } from '../../api/discover';
import { Card, EmptyState, Skeleton, Text, screenGutter, useTheme, useToast } from '../../design';
import { t } from '../../i18n';
import { PausedNotice } from '../pause/PausedNotice';
import { SyncSignalModal } from '../../components/SyncSignalModal';
import { LikeSheet } from './LikeSheet';
import { ProfileStory } from './ProfileStory';
import { SafetyOverflowSheet } from './SafetyOverflowSheet';
import { TodayDone } from './TodayDone';
import { YourTurnLimitSheet } from './YourTurnLimitSheet';
import { toStoryProfile } from './storyModel';
import { useDiscoverDeck } from './useDiscoverDeck';
import { useViewerContext } from './useViewerContext';
import { whyYouTwo } from './whyYouTwo';
import type { LikeTarget } from './likeTarget';

interface Limit {
  count: number;
  cap: number;
}

const MATCH_BANNER_GAP = 64;
const NOTICE_MS = 4000;
const HERO_PLACEHOLDER_RATIO = 0.55;

/** The discovery deck: one person at a time as a story, with like, pass and Sync Signal. */
export function DiscoverDeck() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { colors, space } = useTheme();
  const deck = useDiscoverDeck();
  const viewer = useViewerContext();
  const toast = useToast();

  const [likeTarget, setLikeTarget] = useState<LikeTarget | null>(null);
  const [limit, setLimit] = useState<Limit | null>(null);
  const [signalOpen, setSignalOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pausedNotice, setPausedNotice] = useState(false);

  const { current, detail, like } = deck;
  const story = useMemo(() => (current ? toStoryProfile(current, detail) : null), [current, detail]);
  const reasons = useMemo(() => (story ? whyYouTwo(viewer, story) : []), [viewer, story]);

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
      setLikeTarget(null);
      // Paused: the card stays; the notice offers Resume.
      if (outcome.kind === 'paused') setPausedNotice(true);
      if (outcome.kind === 'unavailable') setNotice(t('discover.deck.gone'));
      if (outcome.kind === 'yourTurnLimit') setLimit({ count: outcome.count, cap: outcome.cap });
      return null;
    },
    [current, like],
  );

  const banners = (
    <>
      {deck.matchName ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: insets.top + MATCH_BANNER_GAP, left: screenGutter, right: screenGutter }}
        >
          <Card tone="trust" padding="md" accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text variant="headline" color="onTrustSoft" style={{ textAlign: 'center' }}>
              {t('discover.deck.match', { name: deck.matchName })}
            </Text>
          </Card>
        </View>
      ) : null}
      {notice ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: insets.top + MATCH_BANNER_GAP, left: screenGutter, right: screenGutter }}
        >
          <Card padding="md" accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text variant="callout" style={{ textAlign: 'center' }}>
              {notice}
            </Text>
          </Card>
        </View>
      ) : null}
      {pausedNotice ? (
        <PausedNotice top={insets.top + MATCH_BANNER_GAP} onDone={() => setPausedNotice(false)} />
      ) : null}
    </>
  );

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
        />
      </View>
    );
  }

  if (deck.done || !current || !story) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <TodayDone
          dailyLimit={deck.dailyLimit}
          remainingPicks={deck.remainingPicks}
          onOpenChats={() => navigation.navigate('Main', { screen: 'Chat' })}
          onOpenPremium={() => navigation.navigate('Premium')}
        />
        {banners}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ProfileStory
        key={current.id}
        profile={story}
        reasons={reasons}
        detailLoading={deck.detailLoading}
        topLabel={t('discover.deck.topLabel', { position: deck.position, total: deck.total })}
        insetTop={insets.top}
        onOverflow={() => setOverflowOpen(true)}
        onLikeTarget={setLikeTarget}
        actions={{
          onPass: () => deck.pass(current),
          onLike: () => setLikeTarget({ kind: 'profile' }),
          onSignal: () => setSignalOpen(true),
        }}
      />

      {banners}

      <LikeSheet
        visible={likeTarget !== null}
        target={likeTarget}
        name={current.displayName}
        onClose={() => setLikeTarget(null)}
        onSubmit={submitLike}
      />

      <YourTurnLimitSheet
        visible={limit !== null}
        count={limit?.count ?? 0}
        cap={limit?.cap ?? 0}
        onClose={() => setLimit(null)}
        onOpenChats={openChats}
      />

      <SafetyOverflowSheet
        visible={overflowOpen}
        onClose={() => setOverflowOpen(false)}
        userId={current.id}
        userName={current.displayName}
      />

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
