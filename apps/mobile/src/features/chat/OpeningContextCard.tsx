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
export function OpeningItemView({ item, wide = false }: Readonly<{ item: OpeningItem; wide?: boolean }>) {
  const { colors, radius, space } = useTheme();
  if (item.type === 'photo') {
    // `wide`: the photo spans the card (4:3), so a list card has no empty half beside it.
    const size = wide
      ? { width: '100%' as const, aspectRatio: 4 / 3 }
      : { width: PHOTO_SIZE, height: Math.round(PHOTO_SIZE * 1.25) };
    return (
      <Image
        testID="opening-item-photo"
        source={{ uri: item.url }}
        accessibilityLabel={t('discover.like.itemPhotoA11y')}
        contentFit="cover"
        style={{
          ...size,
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
export function OpeningContextCard({ context, me, otherName }: Readonly<Props>) {
  const { space } = useTheme();
  const copy = openingCopy(context, me, otherName);
  const fromSignal = context.source === 'signal';
  return (
    <Card style={{ marginHorizontal: space.lg, marginVertical: space.md }} testID="opening-context">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Icon name={fromSignal ? 'syncSignal' : 'heart'} size={16} color="primary" />
        <Text variant="label" color="textSecondary" style={{ marginLeft: space.xs, flex: 1 }}>
          {copy.title}
        </Text>
      </View>
      {context.item ? <OpeningItemView item={context.item} wide={fromSignal} /> : null}
      {copy.noteLabel ? (
        <View style={{ marginTop: space.sm }}>
          {/* The title already says "Sync Signal"; repeating it above the quote is noise. */}
          {fromSignal ? null : (
            <Text variant="caption" color="textMuted">
              {copy.noteLabel}
            </Text>
          )}
          <Text variant="prompt" style={{ marginTop: space.xxs }}>
            {`“${context.note}”`}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}
