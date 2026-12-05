import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import type { OpeningContext, OpeningItem } from '../../api/discover';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { OpeningItemView } from '../chat/OpeningContextCard';

const THUMB_WIDTH = 64;
const THUMB_HEIGHT = 80;

/** "You liked this" / "{name} liked this", or the Sync Signal wording when a signal made the match. */
export function matchItemLabel(fromSignal: boolean, fromMe: boolean, name: string): string {
  if (fromSignal) return t(fromMe ? 'discover.match.signalItemMine' : 'discover.match.signalItemTheirs', { name });
  return fromMe ? t('discover.match.itemMine') : t('discover.match.itemTheirs', { name });
}

/** "Your note" / "{name}'s note", or the Sync Signal wording when a signal made the match. */
export function matchNoteLabel(fromSignal: boolean, fromMe: boolean, name: string): string {
  if (fromSignal) return t(fromMe ? 'chat.opening.signalNoteMine' : 'chat.opening.signalNoteTheirs', { name });
  return fromMe ? t('chat.opening.noteMine') : t('chat.opening.noteTheirs', { name });
}

/** The liked item: a photo as a small thumbnail beside its label, anything else under it. */
function StoryItem({ item, label }: Readonly<{ item: OpeningItem; label: string }>) {
  const { colors, radius, space } = useTheme();
  if (item.type !== 'photo') {
    return (
      <>
        <Text variant="label" color="textSecondary">
          {label}
        </Text>
        <OpeningItemView item={item} />
      </>
    );
  }
  // A photo is one of the portraits above: a small thumbnail beside the label
  // keeps the card balanced instead of a second large copy with an empty half.
  return (
    <View testID="match-story-photo" style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Image
        source={{ uri: item.url }}
        accessibilityLabel={t('discover.like.itemPhotoA11y')}
        contentFit="cover"
        style={{
          width: THUMB_WIDTH,
          height: THUMB_HEIGHT,
          borderRadius: radius.md,
          backgroundColor: colors.surfaceMuted,
        }}
      />
      <Text variant="label" color="textSecondary" style={{ flex: 1, marginLeft: space.md }}>
        {label}
      </Text>
    </View>
  );
}

interface StoryProps {
  context: OpeningContext;
  /** True when the signed-in person sent the like or signal. */
  fromMe: boolean;
  name: string;
}

/** What was liked and the comment that came with it, under the two portraits of the match moment. */
export function MatchStory({ context, fromMe, name }: Readonly<StoryProps>) {
  const { colors, radius, space } = useTheme();
  const fromSignal = context.source === 'signal';
  return (
    <View
      testID="match-story"
      style={{
        marginTop: space.xl,
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space.md,
      }}
    >
      {context.item ? <StoryItem item={context.item} label={matchItemLabel(fromSignal, fromMe, name)} /> : null}
      {context.note ? (
        <View style={{ marginTop: context.item ? space.md : 0 }}>
          <Text variant="caption" color="textMuted">
            {matchNoteLabel(fromSignal, fromMe, name)}
          </Text>
          <Text variant="prompt" style={{ marginTop: space.xxs }}>
            {`“${context.note}”`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
