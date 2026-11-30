/**
 * The Likes tab without a pass: how many likes are live and which of MY items each one was about
 * (my photo, one of my answers, my voice answer or my profile). Never who: no faces, no names and
 * no person-shaped placeholders. One plain line under the list says a pass shows who, with a small
 * link to it. With no likes: a calm empty state, nothing else.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import type { LikesSummaryItem } from '../../api/likes';
import type { Profile } from '../../api/profile';
import { Button, Card, EmptyState, Icon, Text, useTheme } from '../../design';
import { t, tp } from '../../i18n';
import { NoLikesIllustration } from '../../design/illustrations';
import { describeLikedWhat } from './likedWhat';

const THUMB = 48;

interface Props {
  count: number;
  items: readonly LikesSummaryItem[];
  myProfile: Profile | null;
  /** The server capped the list: more likes exist than the rows shown (T-197). */
  truncated?: boolean;
  onSeePasses: () => void;
  /** The empty state's one forward step. */
  onGoDiscover: () => void;
}

export function LikesTeaser({ count, items, myProfile, truncated = false, onSeePasses, onGoDiscover }: Props) {
  const { colors, space, radius } = useTheme();

  if (count === 0) {
    return (
      <View style={styles.center} testID="likes-empty">
        <EmptyState
          illustration={<NoLikesIllustration />}
          title={t('likes.empty.title')}
          body={t('likes.empty.body')}
          primaryAction={{ label: t('common.goToDiscover'), onPress: onGoDiscover }}
        />
      </View>
    );
  }

  return (
    <FlashList
      testID="likes-teaser"
      data={items as LikesSummaryItem[]}
      // No ids on purpose: the position is all the list needs.
      keyExtractor={(_, index) => String(index)}
      extraData={myProfile}
      contentContainerStyle={{ paddingTop: space.md, paddingBottom: space.x4 }}
      ListHeaderComponent={
        <Text variant="title2" style={{ marginHorizontal: space.lg, marginBottom: space.md }}>
          {tp('likes.free.headline', count)}
        </Text>
      }
      renderItem={({ item, index }) => {
        const liked = describeLikedWhat(item.target, myProfile);
        return (
          <Card style={{ marginHorizontal: space.lg, marginBottom: space.sm }} testID={`likes-teaser-item-${index}`}>
            <View style={[styles.row, { gap: space.md }]}>
              {liked.photoUrl ? (
                <Image
                  source={{ uri: liked.photoUrl }}
                  style={{ width: THUMB, height: THUMB, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }}
                  contentFit="cover"
                  accessible={false}
                  testID={`likes-teaser-thumb-${index}`}
                />
              ) : (
                <View
                  style={[
                    styles.icon,
                    { width: THUMB, height: THUMB, borderRadius: radius.sm, backgroundColor: colors.primarySoft },
                  ]}
                >
                  <Icon name="heart" size={20} color="onPrimarySoft" />
                </View>
              )}
              <Text variant="body" style={styles.flex}>
                {liked.text}
              </Text>
            </View>
          </Card>
        );
      }}
      ListFooterComponent={
        <View>
          {truncated && items.length > 0 ? (
            <Text
              variant="callout"
              color="textSecondary"
              style={{ marginHorizontal: space.lg, marginTop: space.md, textAlign: 'center' }}
              testID="likes-truncated"
            >
              {t('likes.showingLatest', { count: items.length })}
            </Text>
          ) : null}
          <View style={[styles.passLine, { marginHorizontal: space.lg, marginTop: space.md }]}>
            <Text variant="callout" color="textSecondary">
              {t('likes.free.passLine')}
            </Text>
            <Button label={t('likes.free.passLink')} variant="quiet" size="sm" onPress={onSeePasses} />
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  passLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
});
