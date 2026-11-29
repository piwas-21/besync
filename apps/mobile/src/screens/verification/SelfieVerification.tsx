// design: tokens-only
/**
 * Selfie verification (Soul Verification):
 * initiate request -> take live selfie -> upload for face comparison.
 */

import React, { useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { verificationApi } from '../../api/verification';
import { prepareImageForUpload } from '../../utils/imageUpload';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { FormError } from '../../features/auth/FormError';
import { extractApiError } from '../../features/verification/extractApiError';

interface Props {
  /** Called after the selfie was accepted for processing (server decides the final state). */
  onSubmitted: () => void;
}

export const SelfieVerification: React.FC<Props> = ({ onSubmitted }) => {
  const { space } = useTheme();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startSelfie = async () => {
    setError(null);

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('verification.selfie.permissionTitle'), t('verification.selfie.permissionBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('verification.selfie.openSettings'), onPress: () => void Linking.openSettings() },
      ]);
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
  };

  return (
    <View style={{ gap: space.md }}>
      <Text variant="callout" color="textSecondary">
        {t('verification.selfie.body')}
      </Text>
      <Button label={t('verification.selfie.take')} onPress={startSelfie} loading={isBusy} />
      {error ? <FormError message={error} /> : null}
    </View>
  );
};
