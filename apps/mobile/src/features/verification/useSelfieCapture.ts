/**
 * The live-selfie check as a hook: camera permission, a front-camera shot, then upload for the face
 * comparison. Screens decide where the button sits (inline on the verification screen, pinned at the
 * bottom in onboarding); this owns the flow, the busy state and the error line.
 */

import { useCallback, useState } from 'react';
import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { verificationApi } from '../../api/verification';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { t } from '../../i18n';
import { extractApiError } from './extractApiError';

export interface SelfieCapture {
  start: () => Promise<void>;
  isBusy: boolean;
  error: string | null;
}

/** `onSubmitted` runs once the selfie was accepted for processing (the server decides the badge). */
export function useSelfieCapture(onSubmitted: () => void): SelfieCapture {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(async () => {
    setError(null);

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        t('verification.selfie.permissionTitle'),
        t('verification.selfie.permissionBody'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('verification.selfie.openSettings'),
            onPress: () => void Linking.openSettings(),
          },
        ]
      );
      return;
    }

    const shot = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType: ImagePicker.CameraType.front,
      quality: 0.8,
    });
    if (shot.canceled || shot.assets.length === 0) return;

    setIsBusy(true);
    try {
      const selfieUri = await prepareImageForUpload(shot.assets[0]);
      const request = await verificationApi.initiateSelfie();
      const result = await verificationApi.uploadSelfie(request.id, selfieUri);
      if (result.verified) {
        onSubmitted();
      } else {
        setError(result.reason ?? t('verification.selfie.noMatch'));
      }
    } catch (err) {
      setError(extractApiError(err, t('verification.failed')));
    } finally {
      setIsBusy(false);
    }
  }, [onSubmitted]);

  return { start, isBusy, error };
}
