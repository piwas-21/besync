/**
 * Add and replace for `usePhotoGrid`: pick first (cancelling changes nothing), then wait for queued
 * writes and any pending removal, upload, and reload the grid. One upload at a time.
 */

import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { MAX_PHOTOS } from '../../../api/photos';
import { t } from '../../../i18n';
import { track } from '../../../services/analytics';
import type { PhotoSource } from '../../../utils/pickImage';
import { REPLACE_MESSAGES } from './photoGridTypes';
import { replacePhoto } from './replacePhoto';
import type { PhotoGridCore } from './usePhotoGridCore';

export function usePhotoUploads(
  { photosRef, mountedRef, chainRef, latest, showError, refresh }: PhotoGridCore,
  commitPending: () => Promise<void>,
) {
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const busyRef = useRef(false);

  const add = useCallback(
    async (source: PhotoSource) => {
      if (busyRef.current) return;
      if (photosRef.current.length >= MAX_PHOTOS) {
        Alert.alert(t('photos.limitTitle'), t('photos.limitBody', { max: MAX_PHOTOS }));
        return;
      }
      busyRef.current = true;
      try {
        const uri = await latest.current.pick(source);
        if (uri === null) return;
        await chainRef.current;
        await commitPending();
        setUploading(true);
        await latest.current.prepare?.();
        await latest.current.api.upload(uri);
        track('profile_photo_added');
        await refresh();
      } catch {
        if (mountedRef.current) showError('editProfile.photos.error.upload');
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setUploading(false);
      }
    },
    [commitPending, refresh, showError, photosRef, mountedRef, chainRef, latest],
  );

  const replace = useCallback(
    async (photoId: string, source: PhotoSource) => {
      if (busyRef.current) return;
      const index = photosRef.current.findIndex((p) => p.id === photoId);
      if (index < 0) return;
      const wasMain = index === 0;
      if (wasMain && latest.current.verified && !(await latest.current.confirmMainChange())) return;
      busyRef.current = true;
      try {
        // Pick and prepare first: cancelling changes nothing.
        const uri = await latest.current.pick(source);
        if (uri === null) return;
        await chainRef.current;
        await commitPending();
        setBusyId(photoId);
        const { api: serverApi, cache: files } = latest.current;
        const outcome = await replacePhoto(
          {
            api: serverApi,
            cacheOldPhoto: files.cachePhoto,
            discardCache: files.discardCachedPhoto,
            maxPhotos: MAX_PHOTOS,
          },
          { photos: photosRef.current, oldId: photoId, newUri: uri },
        );
        if (!mountedRef.current) return;
        if (outcome.status === 'ok') {
          track('profile_photo_added');
        } else {
          showError(REPLACE_MESSAGES[outcome.status]);
        }
        if (wasMain && latest.current.verified && outcome.status !== 'unchanged') latest.current.onMainChanged?.();
        if (outcome.status !== 'unchanged') await refresh();
      } catch {
        // The picker or the image preparation failed: nothing was sent.
        if (mountedRef.current) showError('editProfile.photos.error.replace');
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusyId(null);
      }
    },
    [commitPending, refresh, showError, photosRef, mountedRef, chainRef, latest],
  );

  return { uploading, busyId, add, replace };
}
