/**
 * One person who liked you: their photo and name (embedded in the like), what they
 * liked, their note, and two calm actions: "Like back" and "Not for me".
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { ReceivedLike } from '../../api/likes';
import { Button, Card, Icon, PressableScale, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { LikedWhat } from './likedWhat';

const AVATAR = 64;
const THUMB = 40;

interface Props {
  like: ReceivedLike;
  likedWhat: LikedWhat;
  busy: boolean;
  onLikeBack: (like: ReceivedLike) => void;
  onPass: (like: ReceivedLike) => void;
  onOpenProfile: (userId: string) => void;
}

export function LikeRow({ like, likedWhat, busy, onLikeBack, onPass, onOpenProfile }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const { liker } = like;
  const name = liker.displayName;
  const title = liker.age === null ? name : t('likes.nameAge', { name, age: liker.age });
  const photoUrl = liker.photoUrl;

  return (
    <Card style={{ marginHorizontal: space.lg, marginBottom: space.md }} testID={`like-row-${like.id}`}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('likes.viewProfile', { name })}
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
            <Icon name="profile" size={24} color="onPrimarySoft" />
          </View>
        )}
        <View style={styles.flex}>
          <Text variant="title2" numberOfLines={1}>
            {title}
          </Text>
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
