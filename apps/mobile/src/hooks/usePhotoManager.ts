/**
 * usePhotoManager
 * Shared photo state + actions for onboarding and profile edit:
 * pick (library/camera) -> presigned upload -> confirm, delete, reorder, set primary.
 */

import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { track } from '../services/analytics';
import { photosApi, MAX_PHOTOS, type PhotoRecord } from '../api/photos';
import { assertAllowedImageType, prepareImageForUpload } from '../utils/imageUpload';

export type PhotoSource = 'library' | 'camera';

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

const showPermissionDenied = (source: PhotoSource) => {
  const what = source === 'camera' ? 'camera' : 'photo library';
  Alert.alert(
    'Permission needed',
    `BeSync needs access to your ${what} to add a photo. You can enable it in Settings.`,
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open Settings', onPress: () => void Linking.openSettings() },
    ],
  );
};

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
        setError(extractMessage(err, 'Could not load photos.'));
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
        Alert.alert('Photo limit', `You can add up to ${MAX_PHOTOS} photos.`);
        return;
      }

      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showPermissionDenied(source);
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (result.canceled || result.assets.length === 0) return;

      const asset = result.assets[0];
      setIsBusy(true);
      setError(null);
      try {
        if (prepare) await prepare();
        assertAllowedImageType(asset);
        const jpegUri = await prepareImageForUpload(asset);
        await photosApi.upload(jpegUri);
        track('profile_photo_added');
        await refresh();
      } catch (err) {
        const message = extractMessage(err, 'Upload failed. Please try again.');
        setError(message);
        Alert.alert('Upload failed', message);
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
        Alert.alert('Error', message);
      } finally {
        setIsBusy(false);
      }
    },
    [refresh],
  );

  const remove = useCallback(
    (photoId: string) => runAction(() => photosApi.remove(photoId), 'Could not delete photo.'),
    [runAction],
  );

  const makePrimary = useCallback(
    (photoId: string) =>
      runAction(() => photosApi.setPrimary(photoId), 'Could not set primary photo.'),
    [runAction],
  );

  const move = useCallback(
    (index: number, delta: -1 | 1) => {
      const target = index + delta;
      if (target < 0 || target >= photos.length) return Promise.resolve();
      const ids = photos.map((p) => p.id);
      const reordered = ids.map((id, i) => (i === index ? ids[target] : i === target ? ids[index] : id));
      return runAction(() => photosApi.reorder(reordered), 'Could not reorder photos.');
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

export default usePhotoManager;
