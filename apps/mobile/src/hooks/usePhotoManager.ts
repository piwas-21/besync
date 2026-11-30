/**
 * usePhotoManager
 * Shared photo state + actions for onboarding and profile edit:
 * pick (library/camera) -> presigned upload -> confirm, delete, reorder, set primary.
 */

import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { t } from '../i18n';
import { track } from '../services/analytics';
import { photosApi, MAX_PHOTOS, type PhotoRecord } from '../api/photos';
import { pickImage, type PhotoSource } from '../utils/pickImage';

const extractMessage = (error: unknown, fallback: string): string => {
  const message = (error as { response?: { data?: { message?: string | string[] } } })?.response
    ?.data?.message;
  if (Array.isArray(message)) return message.join('\n');
  if (typeof message === 'string' && message.length > 0) return message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
};

const sortPhotos = (photos: PhotoRecord[]): PhotoRecord[] =>
  [...photos].sort((a, b) => a.order - b.order);

interface UsePhotoManagerOptions {
  /** When false, /photos is not fetched on mount (e.g. profile not created yet). */
  autoLoad?: boolean;
  /** Runs before the first server call (e.g. make sure the profile exists). */
  prepare?: () => Promise<void>;
}

export const usePhotoManager = (options: UsePhotoManagerOptions = {}) => {
  const { prepare, autoLoad = true } = options;
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [isLoading, setIsLoading] = useState(autoLoad);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await photosApi.list();
      setPhotos(sortPhotos(list));
      setError(null);
    } catch (err) {
      // 404 = no profile yet; treat as empty.
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        setPhotos([]);
      } else {
        setError(extractMessage(err, t('photos.loadFailed')));
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (autoLoad) void refresh();
  }, [autoLoad, refresh]);

  const pick = useCallback(
    async (source: PhotoSource) => {
      if (photos.length >= MAX_PHOTOS) {
        Alert.alert(t('photos.limitTitle'), t('photos.limitBody', { max: MAX_PHOTOS }));
        return;
      }

      try {
        const jpegUri = await pickImage(source, () => {
          setIsBusy(true);
          setError(null);
        });
        if (jpegUri === null) return;
        if (prepare) await prepare();
        await photosApi.upload(jpegUri);
        track('profile_photo_added');
        await refresh();
      } catch (err) {
        const message = extractMessage(err, t('photos.uploadFailed'));
        setError(message);
        Alert.alert(t('photos.uploadFailedTitle'), message);
      } finally {
        setIsBusy(false);
      }
    },
    [photos.length, prepare, refresh],
  );

  const runAction = useCallback(
    async (action: () => Promise<unknown>, fallback: string) => {
      setIsBusy(true);
      setError(null);
      try {
        await action();
        await refresh();
      } catch (err) {
        const message = extractMessage(err, fallback);
        setError(message);
        Alert.alert(t('photos.errorTitle'), message);
      } finally {
        setIsBusy(false);
      }
    },
    [refresh],
  );

  const remove = useCallback(
    (photoId: string) => runAction(() => photosApi.remove(photoId), t('photos.deleteFailed')),
    [runAction],
  );

  const makePrimary = useCallback(
    (photoId: string) =>
      runAction(() => photosApi.setPrimary(photoId), t('photos.primaryFailed')),
    [runAction],
  );

  const move = useCallback(
    (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= photos.length) return Promise.resolve();
      const ids = photos.map((p) => p.id);
      const reordered = ids.map((id, i) => (i === index ? ids[target] : i === target ? ids[index] : id));
      return runAction(() => photosApi.reorder(reordered), t('photos.reorderFailed'));
    },
    [photos, runAction],
  );

  return {
    photos,
    isLoading,
    isBusy,
    error,
    canAddMore: photos.length < MAX_PHOTOS,
    pick,
    remove,
    makePrimary,
    move,
    refresh,
  };
};
