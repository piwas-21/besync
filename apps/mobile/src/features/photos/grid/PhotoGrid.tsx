/**
 * The 3 x 2 photo grid. This is the only file that imports react-native-sortables.
 *
 * Filled photos are draggable (long-press lifts, a tap opens the photo sheet); empty slots are
 * fixed handles, so a photo can never be dropped behind them. Whatever the library ends up doing,
 * `onDrop` receives the six slot keys and the model puts the filled photos first again.
 */

import React, { useCallback, useMemo, useRef } from 'react';
import Sortable from 'react-native-sortables';
import { useTheme } from '../../../design';
import type { PhotoRecord } from '../../../api/photos';
import { EmptySlot } from './EmptySlot';
import { PhotoTile } from './PhotoTile';
import { photoAccessibilityActions, photoAccessibilityLabel } from './photoA11y';
import { photoHaptics } from './photoHaptics';
import { buildSlots, GRID_COLUMNS, SLOT_COUNT, type GridSlot } from './photoGridModel';
import { t } from '../../../i18n';

/** A press shorter than this is a tap, not a lift. */
const LIFT_DELAY_MS = 250;
const LIFT_SCALE = 1.06;
/** A tap this soon after a lift started or ended is the release of that lift, not a tap. */
const TAP_AFTER_DRAG_MS = 600;

interface Props {
  photos: readonly PhotoRecord[];
  /** The photo being replaced (shows a spinner over it). */
  busyId: string | null;
  /** A photo is being added into the first empty slot. */
  uploading: boolean;
  /** Changes when the grid must show the photo list again (a declined or failed drop). */
  layoutVersion: number;
  onDrop: (slotKeys: string[]) => void;
  onOpenPhoto: (photo: PhotoRecord, index: number) => void;
  onAddPhoto: () => void;
  onMove: (photoId: string, delta: -1 | 1) => void;
  onMakeMain: (photoId: string) => void;
  onRemove: (photoId: string) => void;
}

const slotKey = (slot: GridSlot) => slot.key;

export function PhotoGrid({
  photos,
  busyId,
  uploading,
  layoutVersion,
  onDrop,
  onOpenPhoto,
  onAddPhoto,
  onMove,
  onMakeMain,
  onRemove,
}: Readonly<Props>) {
  const { space, reduceMotion } = useTheme();
  const slots = useMemo(() => buildSlots(photos, SLOT_COUNT), [photos]);
  const total = photos.length;
  const lastDragAt = useRef(0);

  const renderItem = useCallback(
    ({ item }: { item: GridSlot }) => {
      if (item.kind === 'empty') {
        return (
          <Sortable.Handle mode="fixed-order">
            <EmptySlot uploading={uploading && item.slot === total} onPress={onAddPhoto} />
          </Sortable.Handle>
        );
      }
      const index = photos.findIndex((p) => p.id === item.photo.id);
      return (
        <Sortable.Handle mode="draggable">
        <Sortable.Touchable
          onTap={() => {
            if (Date.now() - lastDragAt.current < TAP_AFTER_DRAG_MS) return;
            onOpenPhoto(item.photo, index);
          }}
          testID={`photo-tile-${index}`}
          accessible
          accessibilityRole="button"
          accessibilityLabel={photoAccessibilityLabel(index, total)}
          accessibilityHint={t('editProfile.photos.slotHint')}
          accessibilityState={{ busy: busyId === item.photo.id }}
          accessibilityActions={photoAccessibilityActions(index, total)}
          onAccessibilityAction={(event) => {
            const name = event.nativeEvent.actionName;
            if (name === 'activate') onOpenPhoto(item.photo, index);
            else if (name === 'moveEarlier') onMove(item.photo.id, -1);
            else if (name === 'moveLater') onMove(item.photo.id, 1);
            else if (name === 'makeMain') onMakeMain(item.photo.id);
            else if (name === 'remove') onRemove(item.photo.id);
          }}
        >
          <PhotoTile photo={item.photo} isMain={index === 0} busy={busyId === item.photo.id} />
        </Sortable.Touchable>
        </Sortable.Handle>
      );
    },
    [busyId, onAddPhoto, onMakeMain, onMove, onOpenPhoto, onRemove, photos, total, uploading],
  );

  return (
    <Sortable.Grid<GridSlot>
      key={layoutVersion}
      data={slots}
      keyExtractor={slotKey}
      renderItem={renderItem}
      columns={GRID_COLUMNS}
      rowGap={space.xs}
      columnGap={space.xs}
      customHandle
      hapticsEnabled={false}
      overDrag="none"
      dragActivationDelay={LIFT_DELAY_MS}
      activeItemScale={reduceMotion ? 1 : LIFT_SCALE}
      activeItemShadowOpacity={reduceMotion ? 0 : 0.25}
      inactiveItemOpacity={1}
      activationAnimationDuration={reduceMotion ? 0 : 150}
      dropAnimationDuration={reduceMotion ? 0 : 200}
      onDragStart={() => {
        lastDragAt.current = Date.now();
        photoHaptics.lift();
      }}
      onOrderChange={photoHaptics.slotChange}
      onDragEnd={({ data }) => {
        lastDragAt.current = Date.now();
        photoHaptics.drop();
        onDrop(data.map(slotKey));
      }}
    />
  );
}
