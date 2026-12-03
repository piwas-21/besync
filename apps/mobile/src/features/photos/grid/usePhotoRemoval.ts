/**
 * Remove with a timed Undo for `usePhotoGrid`: the photo is hidden at once, the DELETE goes out when
 * the Undo window ends (or a second removal, an upload or leaving the screen ends it early).
 */

import { useCallback } from 'react';
import { t } from '../../../i18n';
import { hideForRemoval, restoreRemoval } from './photoGridModel';
import { UNDO_MS, UNDO_MS_SCREEN_READER } from './photoGridTypes';
import type { PhotoGridCore } from './usePhotoGridCore';

export function usePhotoRemoval({
  photosRef,
  pendingRef,
  mountedRef,
  screenReaderRef,
  latest,
  setPhotos,
  showError,
  enqueue,
  refresh,
}: PhotoGridCore) {
  const commitPending = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    const { photo, index } = pending.removal;
    try {
      await latest.current.api.remove(photo.id);
      if (index === 0 && latest.current.verified) latest.current.onMainChanged?.();
      latest.current.onRemovalCommitted?.();
    } catch (err) {
      // Already gone on the server: that is what was asked for.
      if ((err as { response?: { status?: number } })?.response?.status === 404) {
        latest.current.onRemovalCommitted?.();
        return;
      }
      if (!mountedRef.current) return;
      setPhotos(restoreRemoval(photosRef.current, pending.removal));
      showError('editProfile.photos.error.remove');
    }
  }, [setPhotos, showError, pendingRef, latest, mountedRef, photosRef]);

  const undoRemoval = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    setPhotos(restoreRemoval(photosRef.current, pending.removal));
    // Back in the first slot may disagree with the server's primary (another photo was made main meanwhile).
    if (pending.removal.index === 0) void enqueue(() => refresh());
  }, [enqueue, refresh, setPhotos, pendingRef, photosRef]);

  const remove = useCallback(
    async (photoId: string) => {
      const current = photosRef.current;
      const index = current.findIndex((p) => p.id === photoId);
      if (index < 0) return;
      if (index === 0 && latest.current.verified && !(await latest.current.confirmMainChange())) return;
      // A second removal ends the first one's Undo window.
      if (pendingRef.current) void commitPending();
      const hidden = hideForRemoval(photosRef.current, photoId);
      if (!hidden) return;
      setPhotos(hidden.visible);
      const duration = screenReaderRef.current ? UNDO_MS_SCREEN_READER : UNDO_MS;
      const timer = setTimeout(() => void commitPending(), duration);
      pendingRef.current = { removal: hidden.pending, timer };
      latest.current.toast.show({
        message: t('editProfile.photos.removed'),
        durationMs: duration,
        action: { label: t('editProfile.photos.undo'), onPress: undoRemoval },
      });
    },
    [commitPending, setPhotos, undoRemoval, photosRef, latest, pendingRef, screenReaderRef],
  );

  return { commitPending, remove };
}
