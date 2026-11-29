// design: tokens-only
/**
 * People who liked you. Reached from Profile and the Today-done card, never from Chats.
 *
 * With a pass: a FlashList of the people who liked you (photo, name, what they liked, their note)
 * with "Like back" and "Not for me". A match goes to the Chat tab (the like response carries no
 * conversation id). Without a pass: a locked view with no count, no faces and no teasers.
 */

import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ReceivedLike } from '../../api/discover';
import type { RootStackParamList } from '../../navigation/types';
import { EmptyState, useTheme, useToast } from '../../design';
import { t } from '../../i18n';
import { useReceivedLikes, type LikeBackOutcome } from '../../features/likes/useReceivedLikes';
import { LikeRow } from '../../features/likes/LikeRow';
import { LikesLocked } from '../../features/likes/LikesLocked';
import { describeLikedWhat } from '../../features/likes/likedWhat';
import { YourTurnLimitSheet } from '../../features/discover/YourTurnLimitSheet';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export const LikesReceivedScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const { colors, space } = useTheme();
  const toast = useToast();
  const { status, likes, likers, myProfile, busyIds, reload, requestProfiles, likeBack, pass } = useReceivedLikes();
  const [limit, setLimit] = useState<{ count: number; cap: number } | null>(null);

  // On every focus: coming back from Passes after buying one unlocks the list.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const nameOf = useCallback(
    (userId: string): string => {
      const liker = likers[userId];
      return liker && liker !== 'failed' ? liker.displayName : t('likes.someone');
    },
    [likers],
  );

  const openChats = useCallback(() => navigation.navigate('Main', { screen: 'Chat' }), [navigation]);

  const showOutcome = useCallback(
    (outcome: LikeBackOutcome, name: string) => {
      switch (outcome.kind) {
        case 'match':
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
      const name = nameOf(like.fromUserId);
      showOutcome(await likeBack(like), name);
    },
    [likeBack, nameOf, showOutcome],
  );

  const handlePass = useCallback(
    async (like: ReceivedLike) => {
      if (!(await pass(like))) toast.show({ message: t('likes.passFailed'), tone: 'error' });
    },
    [pass, toast],
  );

  const needProfile = useCallback((userId: string) => requestProfiles([userId]), [requestProfiles]);
  const openProfile = useCallback(
    (userId: string) => navigation.navigate('PublicProfile', { userId }),
    [navigation],
  );

  const renderItem = ({ item }: { item: ReceivedLike }) => (
    <LikeRow
      like={item}
      liker={likers[item.fromUserId]}
      likedWhat={describeLikedWhat(item.target, myProfile)}
      busy={busyIds.has(item.id)}
      onNeedProfile={needProfile}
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
    if (status === 'locked') {
      return (
        <View style={styles.center}>
          <LikesLocked onSeePasses={() => navigation.navigate('Premium')} />
        </View>
      );
    }
    if (status === 'error') {
      return (
        <View style={styles.center}>
          <EmptyState
            title={t('likes.loadFailed')}
            primaryAction={{ label: t('likes.retry'), onPress: () => void reload() }}
          />
        </View>
      );
    }
    return (
      <FlashList
        data={likes as ReceivedLike[]}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        extraData={{ likers, myProfile, busyIds }}
        contentContainerStyle={{ paddingTop: space.md, paddingBottom: space.x4 }}
        ListEmptyComponent={<EmptyState title={t('likes.empty.title')} body={t('likes.empty.body')} />}
      />
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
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
