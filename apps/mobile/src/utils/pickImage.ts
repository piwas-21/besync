/**
 * Pick one photo from the camera or the library and get it ready to upload: ask for the permission
 * (a denied one explains how to enable it), open the picker, check the type, downsize and re-encode
 * as JPEG. Shared by the onboarding photo manager and the profile editor's photo grid.
 */

import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { t } from '../i18n';
import { assertAllowedImageType, prepareImageForUpload } from './imageUpload';

export type PhotoSource = 'library' | 'camera';

const showPermissionDenied = (source: PhotoSource) => {
  Alert.alert(
    t('photos.permissionTitle'),
    t(source === 'camera' ? 'photos.permissionCamera' : 'photos.permissionLibrary'),
    [
      { text: t('photos.cancel'), style: 'cancel' },
      { text: t('photos.openSettings'), onPress: () => void Linking.openSettings() },
    ],
  );
};

/**
 * A local JPEG uri ready to upload, or null when the permission is denied or the person cancels
 * (nothing to report in either case). Throws when the picked file is not an allowed photo type or
 * cannot be prepared; the caller decides how to tell the person. `onAsset` runs once the picker
 * returned an image, before it is prepared (the moment a busy spinner may start).
 */
export async function pickImage(source: PhotoSource, onAsset?: () => void): Promise<string | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    showPermissionDenied(source);
    return null;
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  onAsset?.();
  assertAllowedImageType(asset);
  return prepareImageForUpload(asset);
}
