import React from 'react';
import { Image, View } from 'react-native';
import { Icon, PressableScale, Text, useTheme, type IconName } from '../../design';
import { t } from '../../i18n';
import type { PhotoRecord } from '../../api/photos';

interface Props {
  photo: PhotoRecord;
  /** Zero-based position in the grid. */
  index: number;
  total: number;
  busy: boolean;
  onDelete: (photoId: string) => void;
  onMakePrimary: (photoId: string) => void;
  onMove: (index: number, delta: -1 | 1) => void;
}

const CHIP = 32;
const SCRIM_OPACITY = 0.7;

/** One photo in the grid: the image, the "Main" badge, a delete button and move / make-main controls. */
export function PhotoCell({ photo, index, total, busy, onDelete, onMakePrimary, onMove }: Props) {
  const { colors, space, radius } = useTheme();
  const n = index + 1;
  const isFirst = index === 0;
  const isLast = index === total - 1;

  const chip = (opacity = 1) => ({
    width: CHIP,
    height: CHIP,
    borderRadius: radius.full,
    backgroundColor: colors.scrim,
    opacity,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  });
  const control = (
    icon: IconName,
    label: string,
    onPress: () => void,
    disabled: boolean,
  ) => (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      style={chip(disabled ? 0.3 : SCRIM_OPACITY)}
    >
      <Icon name={icon} size={16} color="onMedia" />
    </PressableScale>
  );

  return (
    <View
      style={{
        width: '31%',
        aspectRatio: 3 / 4,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: colors.surface,
      }}
    >
      <Image
        source={{ uri: photo.url }}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        accessibilityLabel={t('photos.photoLabel', { n })}
      />
      {photo.isPrimary ? (
        <View
          style={{
            position: 'absolute',
            top: space.xs,
            left: space.xs,
            backgroundColor: colors.primary,
            borderRadius: radius.sm,
            paddingHorizontal: space.xs,
            paddingVertical: space.xxs / 2,
          }}
        >
          <Text variant="caption" color="onPrimary">
            {t('photos.main')}
          </Text>
        </View>
      ) : null}
      <View style={{ position: 'absolute', top: space.xxs, right: space.xxs }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('photos.deleteLabel', { n, total })}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => onDelete(photo.id)}
          hitSlop={6}
          style={chip(SCRIM_OPACITY)}
        >
          <Icon name="x" size={16} color="onMedia" />
        </PressableScale>
      </View>
      <View
        style={{
          position: 'absolute',
          bottom: space.xxs,
          left: space.xxs,
          right: space.xxs,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        {control('chevron-left', t('photos.moveLeft', { n }), () => onMove(index, -1), busy || isFirst)}
        {!photo.isPrimary
          ? control('star', t('photos.makeMain', { n }), () => onMakePrimary(photo.id), busy)
          : null}
        {control('chevron-right', t('photos.moveRight', { n }), () => onMove(index, 1), busy || isLast)}
      </View>
    </View>
  );
}
