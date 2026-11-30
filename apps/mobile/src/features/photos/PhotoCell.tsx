import React, { useState } from 'react';
import { Image, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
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

/** Largest target that never overlaps its row neighbour: 44pt, or half the cell when it is narrower than 88pt. */
export const touchSize = (cellWidth: number): number => Math.min(TOUCH, Math.floor(cellWidth / 2));

/** The grid cell is 31% of the container; the screens that host PhotoManager pad it by space.lg per side. */
const CELL_RATIO = 0.31;
const SCRIM_OPACITY = 0.7;
const SCRIM_OPACITY_DISABLED = 0.4;

/**
 * One photo in the grid: the image, the "Main" badge (primary photo) or a make-main star (others)
 * top-left, a delete button top-right and the two move chevrons at the bottom. Every control is a
 * 44pt target flush with the cell corners (the 28pt chip is centred in it), so the touch area is
 * 44 x 44 inside the cell bounds. On a >= 375pt phone the cell is ~100pt wide and the two bottom
 * targets (88pt) fit side by side; on a narrower cell (320pt phone, ~84pt) the targets shrink to half
 * the measured cell width so a row's two targets never overlap.
 */
export function PhotoCell({ photo, index, total, busy, onDelete, onMakePrimary, onMove }: Props) {
  const { colors, space, radius } = useTheme();
  const n = index + 1;
  const { width: windowWidth } = useWindowDimensions();
  const [cellWidth, setCellWidth] = useState<number | null>(null);
  const touch = touchSize(cellWidth ?? CELL_RATIO * (windowWidth - 2 * space.lg));
  const onLayout = (e: LayoutChangeEvent) => setCellWidth(e.nativeEvent.layout.width);

  const chip = (icon: IconName, label: string, onPress: () => void, disabled: boolean) => (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ width: touch, height: touch, alignItems: 'center', justifyContent: 'center' }}
    >
      {/* The alpha sits on the background only, so the icon keeps full contrast. */}
      <View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: (touch - CHIP) / 2,
            left: (touch - CHIP) / 2,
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
      testID={`photo-cell-${index}`}
      onLayout={onLayout}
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
      <View style={{ position: 'absolute', top: 0, left: 0, minHeight: touch, justifyContent: 'center' }}>
        {photo.isPrimary ? (
          <View
            style={{
              marginLeft: space.xxs,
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
        {chip('close', t('photos.deleteLabel', { n, total }), () => onDelete(photo.id), busy)}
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
        {chip('chevronLeft', t('photos.moveLeft', { n }), () => onMove(index, -1), busy || index === 0)}
        {chip('chevronRight', t('photos.moveRight', { n }), () => onMove(index, 1), busy || index === total - 1)}
      </View>
    </View>
  );
}
