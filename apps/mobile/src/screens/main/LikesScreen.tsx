// design: tokens-only
/**
 * The Likes tab (T-119).
 *
 * With a pass: a FlashList of the people who liked you (photo, name, what they liked, their note)
 * with "Like back" and "Not for me"; everything comes with the list, no per-person calls. A match
 * goes to the Chat tab (the like response carries no conversation id).
 * Without a pass: how many likes are live and which of my items were liked, never who
 * (see LikesTeaser).
 */

import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReceivedLike } from '../../api/likes';
import type { RootStackParamList } from '../../navigation/types';
import { EmptyState, Text, haptics, useTheme, useToast } from '../../design';
import { GenericIllustration, NoLikesIllustration } from '../../design/illustrations';
import { t } from '../../i18n';
import { useReceivedLikes, type LikeBackOutcome } from '../../features/likes/useReceivedLikes';
import { LikeRow } from '../../features/likes/LikeRow';
import { LikesTeaser } from '../../features/likes/LikesTeaser';
import { describeLikedWhat } from '../../features/likes/likedWhat';
import { YourTurnLimitSheet } from '../../features/discover/YourTurnLimitSheet';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export const LikesScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { colors, space } = useTheme();
  const toast = useToast();
  const { status, summary, likes, myProfile, busyIds, reload, likeBack, pass } = useReceivedLikes();
  const [limit, setLimit] = useState<{ count: number; cap: number } | null>(null);

  // On every focus: coming back from Passes after buying one shows the people.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const openChats = useCallback(() => navigation.navigate('Main', { screen: 'Chat' }), [navigation]);

  const showOutcome = useCallback(
    (outcome: LikeBackOutcome, name: string) => {
      switch (outcome.kind) {
        case 'match':
          haptics.success();
          toast.show({ message: t('likes.matched', { name }), tone: 'success' });
          openChats();
          return;
        case 'sent':
          toast.show({ message: t('likes.sent'), tone: 'success' });
          return;
        case 'yourTurnLimit':
          setLimit({ count: outcome.count, cap: outcome.cap });
          return;
        case 'paused':
          toast.show({ message: t('likes.paused') });
          return;
        case 'dailyLimit':
          toast.show({ message: t('likes.dailyLimit') });
          return;
        case 'unavailable':
          toast.show({ message: t('likes.unavailable') });
          return;
        case 'failed':
          toast.show({ message: t('likes.failed'), tone: 'error' });
          return;
        default:
          return;
      }
    },
    [openChats, toast],
  );

  const handleLikeBack = useCallback(
    async (like: ReceivedLike) => {
      showOutcome(await likeBack(like), like.liker.displayName);
    },
    [likeBack, showOutcome],
  );

  const handlePass = useCallback(
    async (like: ReceivedLike) => {
      if (!(await pass(like))) toast.show({ message: t('likes.passFailed'), tone: 'error' });
    },
    [pass, toast],
  );

  const openProfile = useCallback(
    (userId: string) => navigation.navigate('PublicProfile', { userId }),
    [navigation],
  );
  const goToDiscover = useCallback(() => navigation.navigate('Main', { screen: 'Discover' }), [navigation]);
  const seePasses = useCallback(() => navigation.navigate('Premium'), [navigation]);

  const renderItem = ({ item }: { item: ReceivedLike }) => (
    <LikeRow
      like={item}
      likedWhat={describeLikedWhat(item.target, myProfile)}
      busy={busyIds.has(item.id)}
      onLikeBack={(like) => void handleLikeBack(like)}
      onPass={(like) => void handlePass(like)}
      onOpenProfile={openProfile}
    />
  );

  const body = () => {
    if (status === 'loading') {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('likes.loading')} />
        </View>
      );
    }
    if (status === 'error') {
      return (
        <View style={styles.center}>
          <EmptyState
            illustration={<GenericIllustration />}
            title={t('likes.loadFailed')}
            primaryAction={{ label: t('likes.retry'), onPress: () => void reload() }}
          />
        </View>
      );
    }
    if (status === 'free') {
      return (
        <LikesTeaser
          count={summary?.count ?? 0}
          items={summary?.items ?? []}
          myProfile={myProfile}
          truncated={summary?.truncated === true}
          onSeePasses={seePasses}
          onGoDiscover={goToDiscover}
        />
      );
    }
    return (
      <FlashList
        data={likes as ReceivedLike[]}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        extraData={{ myProfile, busyIds }}
        contentContainerStyle={{ paddingTop: space.md, paddingBottom: space.x4 }}
        ListEmptyComponent={
          <EmptyState
            illustration={<NoLikesIllustration />}
            title={t('likes.empty.title')}
            body={t('likes.empty.body')}
            primaryAction={{ label: t('common.goToDiscover'), onPress: goToDiscover }}
          />
        }
        ListFooterComponent={
          summary?.truncated === true && likes.length > 0 ? (
            <Text
              variant="callout"
              color="textSecondary"
              style={{ marginHorizontal: space.lg, marginTop: space.md, textAlign: 'center' }}
              testID="likes-truncated"
            >
              {t('likes.showingLatest', { count: likes.length })}
            </Text>
          ) : null
        }
      />
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
        <Text variant="title1" accessibilityRole="header">
          {t('likes.title')}
        </Text>
      </View>
      {body()}
      <YourTurnLimitSheet
        visible={limit !== null}
        count={limit?.count ?? 0}
        cap={limit?.cap ?? 0}
        onClose={() => setLimit(null)}
        onOpenChats={() => {
          setLimit(null);
          openChats();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center' },
});
