import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Image } from 'expo-image';
import { Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import type { PhotoRecord } from '../../../api/photos';

interface Props {
  photo: PhotoRecord;
  /** Slot 0 carries the small "Main" label. */
  isMain: boolean;
  /** The photo is being replaced: a quiet overlay with a spinner. */
  busy: boolean;
}

/**
 * The look of one photo: no buttons on it. Touch handling (tap, long-press lift) and the screen
 * reader actions are added around it by PhotoGrid.
 */
export function PhotoTile({ photo, isMain, busy }: Readonly<Props>) {
  const { colors, radius, space, reduceMotion } = useTheme();
  return (
    <View
      style={{
        width: '100%',
        aspectRatio: 3 / 4,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: colors.surface,
      }}
    >
      <Image
        source={{ uri: photo.url }}
        style={{ width: '100%', height: '100%' }}
        contentFit="cover"
        transition={reduceMotion ? 0 : 150}
        accessible={false}
      />
      {isMain ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: space.xs,
            bottom: space.xs,
            backgroundColor: colors.scrim,
            borderRadius: radius.sm,
            paddingHorizontal: space.xs,
            paddingVertical: space.xxs / 2,
          }}
        >
          <Text variant="caption" color="onMedia">
            {t('editProfile.photos.main')}
          </Text>
        </View>
      ) : null}
      {busy ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.overlay,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ActivityIndicator color={colors.onMedia} />
        </View>
      ) : null}
    </View>
  );
}
