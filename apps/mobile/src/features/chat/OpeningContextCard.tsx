import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import type { OpeningContext, OpeningItem } from '../../api/discover';
import { Card, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { openingCopy } from './threadLogic';

interface Props {
  context: OpeningContext;
  me: string | undefined;
  otherName: string;
}

const PHOTO_SIZE = 132;

/** The liked photo or answer, as the first thing in the thread (T-218). A voice answer shows its question only. */
export function OpeningItemView({ item }: { item: OpeningItem }) {
  const { colors, radius, space } = useTheme();
  if (item.type === 'photo') {
    return (
      <Image
        testID="opening-item-photo"
        source={{ uri: item.url }}
        accessibilityLabel={t('discover.like.itemPhotoA11y')}
        contentFit="cover"
        style={{
          width: PHOTO_SIZE,
          height: Math.round(PHOTO_SIZE * 1.25),
          borderRadius: radius.md,
          backgroundColor: colors.surfaceMuted,
          marginTop: space.sm,
        }}
      />
    );
  }
  return (
    <View
      testID="opening-item-prompt"
      style={{ marginTop: space.sm, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: space.md }}
    >
      <Text variant="label" color="textSecondary">
        {item.question}
      </Text>
      {item.type === 'prompt' ? (
        <Text variant="prompt" style={{ marginTop: space.xxs }}>
          {item.answer}
        </Text>
      ) : (
        <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
          {t('discover.like.voiceAnswer')}
        </Text>
      )}
    </View>
  );
}

/** At the start of the thread: what started this match (the liked photo or answer, and the note). */
export function OpeningContextCard({ context, me, otherName }: Props) {
  const { space } = useTheme();
  const copy = openingCopy(context, me, otherName);
  return (
    <Card style={{ marginHorizontal: space.lg, marginVertical: space.md }} testID="opening-context">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Icon name="heart" size={16} color="primary" />
        <Text variant="label" color="textSecondary" style={{ marginLeft: space.xs, flex: 1 }}>
          {copy.title}
        </Text>
      </View>
      {context.item ? <OpeningItemView item={context.item} /> : null}
      {copy.noteLabel ? (
        <View style={{ marginTop: space.sm }}>
          <Text variant="caption" color="textMuted">
            {copy.noteLabel}
          </Text>
          <Text variant="prompt" style={{ marginTop: space.xxs }}>
            {`“${context.note}”`}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}
