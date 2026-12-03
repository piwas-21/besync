/**
 * State and actions of the profile photo grid: load, drag / move / make-main (optimistic, rolled
 * back on failure), remove with a timed Undo, add, and replace.
 *
 * Server writes go out one after another. The display order is `order` ascending with the primary
 * photo first and is never written on load; the photo in the first slot is the main one.
 */

import { useCallback } from 'react';
import { MAX_PHOTOS } from '../../../api/photos';
import {
  applyOrder,
  makeMainOrder,
  mainChanged,
  moveByOffset,
  normalizeAfterDrop,
  reorderPayload,
  sameOrder,
} from './photoGridModel';
import type { PhotoGridOptions } from './photoGridTypes';
import { usePhotoGridCore } from './usePhotoGridCore';
import { usePhotoRemoval } from './usePhotoRemoval';
import { usePhotoUploads } from './usePhotoUploads';

export { UNDO_MS, UNDO_MS_SCREEN_READER, type PhotoGridApi, type PhotoGridOptions } from './photoGridTypes';

export function usePhotoGrid(options: PhotoGridOptions) {
  const core = usePhotoGridCore(options);
  const { photosRef, pendingRef, mountedRef, epochRef, jobSeqRef, latest, setPhotos, showError, refresh, enqueue, bumpLayout } = core;
  const { commitPending, remove } = usePhotoRemoval(core);
  const { uploading, busyId, add, replace } = usePhotoUploads(core, commitPending);

  /** Sets a new order of the visible photos; false when the person declined or nothing changed. */
  const changeOrder = useCallback(
    async (nextIds: string[]): Promise<boolean> => {
      const before = photosRef.current;
      const beforeIds = before.map((p) => p.id);
      if (sameOrder(beforeIds, nextIds)) return false;
      if (nextIds.length !== beforeIds.length) {
        // The grid and the list disagree: show the list again.
        bumpLayout();
        return false;
      }
      const changesMain = mainChanged(beforeIds, nextIds);
      const losesBadge = changesMain && latest.current.verified;
      if (losesBadge && !(await latest.current.confirmMainChange())) {
        bumpLayout();
        return false;
      }
      setPhotos(applyOrder(before, nextIds));
      jobSeqRef.current += 1;
      const pendingIds = pendingRef.current ? [pendingRef.current.removal.photo.id] : [];
      void enqueue(async () => {
        try {
          await latest.current.api.reorder(reorderPayload(nextIds, pendingIds));
          if (changesMain) await latest.current.api.setPrimary(nextIds[0]);
          if (losesBadge) latest.current.onMainChanged?.();
        } catch {
          epochRef.current += 1;
          if (!mountedRef.current) return;
          setPhotos(before);
          bumpLayout();
          showError('editProfile.photos.error.reorder');
          await refresh({ skipIfNewerJob: true });
        }
      });
      return true;
    },
    [bumpLayout, enqueue, refresh, setPhotos, showError, photosRef, pendingRef, mountedRef, epochRef, jobSeqRef, latest],
  );

  /** A drop in the grid: the keys of all six slots in their new order. */
  const drop = useCallback((slotKeys: readonly string[]) => changeOrder(normalizeAfterDrop(slotKeys)), [changeOrder]);

  const move = useCallback(
    (photoId: string, delta: -1 | 1) => {
      const ids = photosRef.current.map((p) => p.id);
      return changeOrder(moveByOffset(ids, ids.indexOf(photoId), delta));
    },
    [changeOrder],
  );

  const makeMain = useCallback(
    (photoId: string) => changeOrder(makeMainOrder(photosRef.current.map((p) => p.id), photoId)),
    [changeOrder],
  );

  return {
    photos: core.photos,
    isLoading: core.isLoading,
    loadFailed: core.loadFailed,
    uploading,
    busyId,
    layoutVersion: core.layoutVersion,
    canAdd: core.photos.length < MAX_PHOTOS,
    reload: core.reload,
    commitPending,
    drop,
    move,
    makeMain,
    remove,
    add,
    replace,
  };
}
