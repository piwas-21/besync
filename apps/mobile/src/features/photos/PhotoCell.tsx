import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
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

/** Visible chip; with HIT_SLOP on every side the touch area is 32 + 2 * 6 = 44 square. */
const CHIP = 32;
const HIT_SLOP = 6;
const SCRIM_OPACITY = 0.7;
const SCRIM_OPACITY_DISABLED = 0.4;

/**
 * One photo in the grid: the image, the "Main" badge (primary photo) or a make-main star (others)
 * top-left, a delete button top-right and the two move chevrons at the bottom. Chips sit
 * `space.xs` (8) in from the edges so their hit slop stays inside the cell, and no two touch
 * areas overlap in a cell as narrow as ~100pt.
 */
export function PhotoCell({ photo, index, total, busy, onDelete, onMakePrimary, onMove }: Props) {
  const { colors, space, radius } = useTheme();
  const n = index + 1;

  const chip = (icon: IconName, label: string, onPress: () => void, disabled: boolean) => (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={HIT_SLOP}
      style={{ width: CHIP, height: CHIP, alignItems: 'center', justifyContent: 'center' }}
    >
      {/* The alpha sits on the background only, so the icon keeps full contrast. */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius.full,
            backgroundColor: colors.scrim,
            opacity: disabled ? SCRIM_OPACITY_DISABLED : SCRIM_OPACITY,
          },
        ]}
      />
      <Icon name={icon} size={16} color={disabled ? 'textMuted' : 'onMedia'} />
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
      <View style={{ position: 'absolute', top: space.xs, left: space.xs }}>
        {photo.isPrimary ? (
          <View
            style={{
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
        ) : (
          chip('star', t('photos.makeMain', { n }), () => onMakePrimary(photo.id), busy)
        )}
      </View>
      <View style={{ position: 'absolute', top: space.xs, right: space.xs }}>
        {chip('x', t('photos.deleteLabel', { n, total }), () => onDelete(photo.id), busy)}
      </View>
      <View
        style={{
          position: 'absolute',
          bottom: space.xs,
          left: space.xs,
          right: space.xs,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        {chip('chevron-left', t('photos.moveLeft', { n }), () => onMove(index, -1), busy || index === 0)}
        {chip('chevron-right', t('photos.moveRight', { n }), () => onMove(index, 1), busy || index === total - 1)}
      </View>
    </View>
  );
}
