/**
 * One person who liked you: their photo and name (loaded when the row is drawn), what they
 * liked, their note, and two calm actions: "Like back" and "Not for me".
 */

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { ReceivedLike } from '../../api/discover';
import { Button, Card, Icon, PressableScale, Skeleton, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { Liker } from './useReceivedLikes';
import type { LikedWhat } from './likedWhat';

const AVATAR = 64;
const THUMB = 40;

interface Props {
  like: ReceivedLike;
  /** undefined while loading, 'failed' when the profile could not be fetched. */
  liker: Liker | undefined;
  likedWhat: LikedWhat;
  busy: boolean;
  onNeedProfile: (userId: string) => void;
  onLikeBack: (like: ReceivedLike) => void;
  onPass: (like: ReceivedLike) => void;
  onOpenProfile: (userId: string) => void;
}

const primaryPhoto = (liker: Liker | undefined): string | null => {
  if (!liker || liker === 'failed') return null;
  return (liker.photos.find((p) => p.isPrimary) ?? liker.photos[0])?.url ?? null;
};

export function LikeRow({ like, liker, likedWhat, busy, onNeedProfile, onLikeBack, onPass, onOpenProfile }: Props) {
  const { colors, space, radius } = useTheme();
  const loading = liker === undefined;
  const loaded = liker !== undefined && liker !== 'failed' ? liker : null;
  const name = loaded?.displayName ?? t('likes.someone');
  const title = loaded ? t('likes.nameAge', { name: loaded.displayName, age: loaded.age }) : name;
  const photoUrl = primaryPhoto(liker);

  // FlashList draws only the rows near the screen, so this is what makes the profile fetch lazy.
  useEffect(() => {
    if (loading) onNeedProfile(like.fromUserId);
  }, [loading, like.fromUserId, onNeedProfile]);

  return (
    <Card style={{ marginHorizontal: space.lg, marginBottom: space.md }} testID={`like-row-${like.id}`}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('likes.viewProfile', { name })}
        disabled={!loaded}
        onPress={() => onOpenProfile(like.fromUserId)}
        style={[styles.header, { gap: space.md }]}
      >
        {photoUrl ? (
          <Image
            source={{ uri: photoUrl }}
            style={{ width: AVATAR, height: AVATAR, borderRadius: radius.full, backgroundColor: colors.surfaceMuted }}
            contentFit="cover"
            accessible={false}
            testID="liker-photo"
          />
        ) : (
          <View
            style={[
              styles.placeholder,
              { width: AVATAR, height: AVATAR, borderRadius: radius.full, backgroundColor: colors.primarySoft },
            ]}
          >
            <Icon name="user" size={28} color="onPrimarySoft" />
          </View>
        )}
        <View style={styles.flex}>
          {loading ? (
            <Skeleton width="60%" height={20} />
          ) : (
            <Text variant="title2" numberOfLines={1}>
              {title}
            </Text>
          )}
          <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
            {likedWhat.text}
          </Text>
        </View>
        {likedWhat.photoUrl ? (
          <Image
            source={{ uri: likedWhat.photoUrl }}
            style={{ width: THUMB, height: THUMB, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }}
            contentFit="cover"
            accessible={false}
          />
        ) : null}
      </PressableScale>

      {like.note ? (
        <Text
          variant="body"
          accessibilityLabel={t('likes.noteA11y', { note: like.note })}
          style={{ marginTop: space.md }}
        >
          {t('likes.note', { note: like.note })}
        </Text>
      ) : null}

      <View style={[styles.actions, { marginTop: space.md, gap: space.xs }]}>
        <Button
          label={t('likes.pass')}
          accessibilityLabel={t('likes.passA11y', { name })}
          variant="quiet"
          size="sm"
          onPress={() => onPass(like)}
          disabled={busy}
        />
        <Button
          label={t('likes.likeBack')}
          accessibilityLabel={t('likes.likeBackA11y', { name })}
          icon="heart"
          size="sm"
          haptic="commit"
          onPress={() => onLikeBack(like)}
          loading={busy}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
});
