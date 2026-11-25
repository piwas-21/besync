/**
 * Selfie verification (Soul Verification):
 * initiate request -> take live selfie -> upload for face comparison.
 */

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { verificationApi } from '../../api/verification';
import { COLORS } from '../../constants';
import { verificationStyles as styles, extractApiError } from './styles';

interface Props {
  onVerified: () => void;
}

export const SelfieVerification: React.FC<Props> = ({ onVerified }) => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startSelfie = async () => {
    setError(null);

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Camera permission needed',
        'BeSync needs camera access to take your verification selfie. You can enable it in Settings.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ],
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
      const request = await verificationApi.initiateSelfie();
      const result = await verificationApi.uploadSelfie(request.id, shot.assets[0].uri);
      if (result.verified) {
        onVerified();
      } else {
        setError(result.reason ?? 'We could not match your selfie. Please try again.');
      }
    } catch (err) {
      setError(extractApiError(err, 'Verification failed. Please try again.'));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <View>
      <Text style={styles.body}>
        Take a live selfie. We compare it with your profile photo to confirm it is really you. The
        selfie is deleted right after the check.
      </Text>
      <TouchableOpacity
        style={[styles.primaryButton, isBusy && styles.disabled]}
        onPress={startSelfie}
        disabled={isBusy}
      >
        {isBusy ? (
          <ActivityIndicator color={COLORS.textPrimary} />
        ) : (
          <Text style={styles.primaryText}>Take selfie</Text>
        )}
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

export default SelfieVerification;
