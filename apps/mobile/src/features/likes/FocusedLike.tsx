/**
 * One received like, in full (T-221): the person's photo, name and age, the item of mine they
 * liked ("Liked your photo" / "Liked your prompt") and their comment in a quote bubble.
 * Unblurred, always. The photo opens the person's profile.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { ReceivedLike } from '../../api/likes';
import type { Profile } from '../../api/profile';
import { Badge, Card, Icon, PressableScale, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { describeLikedItem, type LikedItem } from './likedWhat';

const MY_PHOTO_WIDTH = 144;

interface Props {
  like: ReceivedLike;
  myProfile: Profile | null;
  onOpenProfile: (userId: string) => void;
}

export function FocusedLike({ like, myProfile, onOpenProfile }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const { liker } = like;
  const name = liker.displayName;
  const title = liker.age === null ? name : t('likes.nameAge', { name, age: liker.age });
  const item = describeLikedItem(like.target, myProfile);

  return (
    <View testID="like-focus">
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('likes.viewProfile', { name })}
        onPress={() => onOpenProfile(like.fromUserId)}
      >
        {liker.photoUrl ? (
          <Image
            source={{ uri: liker.photoUrl }}
            style={[styles.photo, { borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }]}
            contentFit="cover"
            accessible={false}
            testID="liker-photo"
          />
        ) : (
          <View
            style={[styles.photo, styles.placeholder, { borderRadius: radius.lg, backgroundColor: colors.primarySoft }]}
          >
            <Icon name="profile" size={24} color="onPrimarySoft" />
          </View>
        )}
        <Text variant="title1" numberOfLines={2} style={{ marginTop: space.md }}>
          {title}
        </Text>
      </PressableScale>
      {liker.verified ? (
        <View style={{ marginTop: space.xs }}>
          <Badge label="Verified" variant="verified" />
        </View>
      ) : null}

      <View style={{ marginTop: space.xl }}>
        <View style={[styles.row, { gap: space.xs }]}>
          <Icon name="heart" size={16} color="textSecondary" weight="fill" />
          <Text variant="label" color="textSecondary" accessibilityRole="header" testID="liked-header">
            {item.header}
          </Text>
        </View>
        <LikedItemView item={item} />
      </View>

      {like.note ? (
        <View
          testID="like-comment"
          accessible
          accessibilityLabel={t('likes.noteA11y', { note: like.note })}
          style={[
            styles.bubble,
            {
              marginTop: space.md,
              padding: space.md,
              borderRadius: radius.lg,
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <Text variant="body">{t('likes.note', { note: like.note })}</Text>
        </View>
      ) : null}
    </View>
  );
}

function LikedItemView({ item }: Readonly<{ item: LikedItem }>) {
  const { colors, space, radius } = useTheme();
  if (item.kind === 'photo' && item.photoUrl) {
    return (
      <Image
        source={{ uri: item.photoUrl }}
        style={[
          styles.myPhoto,
          { marginTop: space.xs, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
        ]}
        contentFit="cover"
        accessibilityLabel={t('likes.item.photoA11y')}
        testID="liked-photo"
      />
    );
  }
  if (item.kind === 'prompt') {
    return (
      <Card style={{ marginTop: space.xs }} testID="liked-prompt">
        {item.question ? (
          <Text variant="callout" color="textSecondary">
            {item.question}
          </Text>
        ) : null}
        <Text variant="prompt" style={item.question ? { marginTop: space.xs } : undefined}>
          {item.answer ?? t('likes.item.fallback')}
        </Text>
      </Card>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 5 },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  myPhoto: { width: MY_PHOTO_WIDTH, aspectRatio: 4 / 5 },
  bubble: { borderWidth: 1 },
});
