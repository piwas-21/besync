/**
 * The Likes tab for free users (T-221): the people who liked you, one at a time, unblurred, with
 * what they liked and what they said. Two actions: "Not for me" and "Like back". A counter says
 * how many are waiting. The end state is calm: an illustration, one sentence, one way forward,
 * no upsell. The only Premium mention is one quiet link in the header row.
 */

import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { ReceivedLike } from '../../api/likes';
import type { Profile } from '../../api/profile';
import { Button, EmptyState, Skeleton, Text, useTheme, useToast } from '../../design';
import { GenericIllustration, NoLikesIllustration } from '../../design/illustrations';
import { t, tp } from '../../i18n';
import { FocusedLike } from './FocusedLike';
import { useLikeStream } from './useLikeStream';
import type { LikeBackOutcome } from './likeBackOutcome';

interface Props {
  myProfile: Profile | null;
  /** The parent shows the toast, the match moment and the limit sheet for a like back. */
  onOutcome: (outcome: LikeBackOutcome, name: string) => void;
  onOpenProfile: (userId: string) => void;
  onGoDiscover: () => void;
  onSeePremium: () => void;
}

export function LikeStreamView({ myProfile, onOutcome, onOpenProfile, onGoDiscover, onSeePremium }: Readonly<Props>) {
  const { colors, space } = useTheme();
  const toast = useToast();
  const { status, like, count, busy, seenAny, load, likeBack, pass } = useLikeStream();

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleLikeBack = useCallback(
    async (current: ReceivedLike) => {
      onOutcome(await likeBack(current), current.liker.displayName);
    },
    [likeBack, onOutcome],
  );

  const handlePass = useCallback(
    async (current: ReceivedLike) => {
      if (!(await pass(current))) toast.show({ message: t('likes.passFailed'), tone: 'error' });
    },
    [pass, toast],
  );

  if (status === 'loading') return <LikesSkeleton />;

  if (status === 'error') {
    return (
      <View style={styles.center}>
        <EmptyState
          illustration={<GenericIllustration />}
          title={t('likes.loadFailed')}
          primaryAction={{ label: t('likes.retry'), onPress: () => void load() }}
        />
      </View>
    );
  }

  if (!like) {
    return (
      <View style={styles.center} testID="likes-empty">
        <EmptyState
          illustration={<NoLikesIllustration />}
          title={seenAny ? t('likes.end.title') : t('likes.empty.title')}
          body={seenAny ? t('likes.end.body') : t('likes.empty.body')}
          primaryAction={{ label: t('common.goToDiscover'), onPress: onGoDiscover }}
        />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={[styles.infoRow, { paddingHorizontal: space.lg, paddingTop: space.xs, gap: space.xs }]}>
        <Text variant="callout" color="textSecondary" testID="likes-counter">
          {tp('likes.free.headline', count)}
        </Text>
        <Button label={t('likes.free.premiumLink')} variant="quiet" size="sm" onPress={onSeePremium} />
      </View>
      <ScrollView
        key={like.id}
        style={styles.flex}
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xl }}
        showsVerticalScrollIndicator={false}
      >
        <FocusedLike like={like} myProfile={myProfile} onOpenProfile={onOpenProfile} />
      </ScrollView>
      <View
        style={[
          styles.actions,
          {
            paddingHorizontal: space.lg,
            paddingVertical: space.md,
            gap: space.sm,
            borderTopColor: colors.border,
            backgroundColor: colors.bg,
          },
        ]}
      >
        <View style={styles.flex}>
          <Button
            label={t('likes.pass')}
            accessibilityLabel={t('likes.passA11y', { name: like.liker.displayName })}
            variant="secondary"
            onPress={() => void handlePass(like)}
            disabled={busy}
            testID="like-pass"
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={t('likes.likeBack')}
            accessibilityLabel={t('likes.likeBackA11y', { name: like.liker.displayName })}
            icon="heart"
            haptic="commit"
            onPress={() => void handleLikeBack(like)}
            loading={busy}
            testID="like-back"
          />
        </View>
      </View>
    </View>
  );
}

/** Same shape as the loaded view: photo, name, item, comment. Also shown while the tab decides which view to use. */
export function LikesSkeleton() {
  const { space } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t('likes.loading')}
      style={{ paddingHorizontal: space.lg, paddingTop: space.md, gap: space.md }}
      testID="likes-skeleton"
    >
      <Skeleton height={20} width="60%" />
      <Skeleton height={320} />
      <Skeleton height={28} width="50%" />
      <Skeleton height={64} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center' },
  infoRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
});
