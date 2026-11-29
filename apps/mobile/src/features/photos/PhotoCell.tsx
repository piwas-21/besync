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

/** Visible chip (28) centred in a 44pt touch target that sits wholly inside the cell (no hitSlop: the cell clips it). */
const CHIP = 28;
const TOUCH = 44;
const SCRIM_OPACITY = 0.7;
const SCRIM_OPACITY_DISABLED = 0.4;

/**
 * One photo in the grid: the image, the "Main" badge (primary photo) or a make-main star (others)
 * top-left, a delete button top-right and the two move chevrons at the bottom. Every control is a
 * 44pt target flush with the cell corners (the 28pt chip is centred in it), so the touch area is
 * 44 x 44 inside the cell bounds. On a >= 375pt phone the cell is ~100pt wide and the two bottom
 * targets (88pt) fit side by side.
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
      style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}
    >
      {/* The alpha sits on the background only, so the icon keeps full contrast. */}
      <View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: (TOUCH - CHIP) / 2,
            left: (TOUCH - CHIP) / 2,
            width: CHIP,
            height: CHIP,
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
      <View style={{ position: 'absolute', top: 0, left: 0, minHeight: TOUCH, justifyContent: 'center', paddingLeft: space.xxs }}>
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
      <View style={{ position: 'absolute', top: 0, right: 0 }}>
        {chip('x', t('photos.deleteLabel', { n, total }), () => onDelete(photo.id), busy)}
      </View>
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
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
