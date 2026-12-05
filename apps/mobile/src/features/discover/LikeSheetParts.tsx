/** The parts of {@link LikeSheet} that only render: the liked item enlarged and the suggested opener. */
import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Button, Card, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { LikeTarget } from './likeTarget';

const PHOTO_ASPECT = 0.8;

/** The liked item, enlarged: the photo, or the question with its answer in the display face. */
export function LikeItemPreview({ target, name }: Readonly<{ target: LikeTarget; name: string }>) {
  const { colors, radius, space } = useTheme();
  if (target.kind === 'profile') {
    return (
      <Text variant="callout" color="textSecondary">
        {t('discover.like.hello', { name })}
      </Text>
    );
  }
  if (target.kind === 'photo') {
    return (
      <Image
        testID="like-item-photo"
        source={{ uri: target.url }}
        accessibilityLabel={target.label}
        contentFit="cover"
        style={{
          width: '100%',
          aspectRatio: PHOTO_ASPECT,
          maxHeight: 360,
          borderRadius: radius.md,
          backgroundColor: colors.surfaceMuted,
        }}
      />
    );
  }
  return (
    <Card padding="md" testID="like-item-prompt">
      <Text variant="label" color="textSecondary">
        {target.question}
      </Text>
      {target.kind === 'prompt' ? (
        <Text variant="prompt" style={{ marginTop: space.xs }}>
          {target.answer}
        </Text>
      ) : (
        <Text variant="body" color="textSecondary" style={{ marginTop: space.xs }}>
          {t('discover.like.voiceAnswer')}
        </Text>
      )}
    </Card>
  );
}

/** One suggested opener built on this device from the liked item, with "Use" to put it in the comment. */
export function OpenerSuggestion({ opener, onUse }: Readonly<{ opener: string; onUse: () => void }>) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      testID="like-opener"
      style={{
        marginTop: space.sm,
        padding: space.md,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceMuted,
        borderColor: colors.border,
        borderWidth: 1,
      }}
    >
      <Text variant="caption" color="textSecondary">
        {t('discover.like.opener.label')}
      </Text>
      <Text variant="body" style={{ marginTop: space.xxs }}>
        {opener}
      </Text>
      <View style={{ alignItems: 'flex-end', marginTop: space.xxs }}>
        <Button
          label={t('discover.like.opener.use')}
          variant="quiet"
          size="sm"
          haptic="selection"
          onPress={onUse}
        />
      </View>
    </View>
  );
}
