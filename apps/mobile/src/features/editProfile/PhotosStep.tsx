import React from 'react';
import { ScrollView, View } from 'react-native';
import { PhotoManager } from '../../components/PhotoManager';
import type { usePhotoManager } from '../../hooks/usePhotoManager';
import { MAX_PHOTOS } from '../../api/photos';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  manager: ReturnType<typeof usePhotoManager>;
  onDone: () => void;
}

/**
 * Second step of creating a profile. Leaving without a photo is allowed (uploads can fail, the
 * person may be offline); the Discover tab enforces the photo rule, so nobody is trapped here.
 */
export function PhotosStep({ manager, onDone }: Props) {
  const { colors, space } = useTheme();
  const hasPhoto = manager.photos.length > 0;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg }}>
      <View style={{ marginTop: space.xl, marginBottom: space.xs }}>
        <Text variant="title2" accessibilityRole="header" style={{ textAlign: 'center' }}>
          {t('editProfile.photosStep.title')}
        </Text>
      </View>
      <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginBottom: space.xl }}>
        {t('editProfile.photosStep.subtitle', { max: MAX_PHOTOS })}
      </Text>
      <PhotoManager manager={manager} />
      <View style={{ marginTop: space.lg }}>
        <Button
          label={hasPhoto ? t('editProfile.photosStep.finish') : t('editProfile.photosStep.later')}
          disabled={manager.isBusy}
          onPress={onDone}
        />
      </View>
    </ScrollView>
  );
}
