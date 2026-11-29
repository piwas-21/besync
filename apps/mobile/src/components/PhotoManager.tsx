// design: tokens-only
/**
 * PhotoManager
 * Editable photo grid (max 6): add from library/camera, delete, reorder, set primary.
 * Presentational; state lives in usePhotoManager.
 */

import React from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../design';
import { t } from '../i18n';
import { MAX_PHOTOS } from '../api/photos';
import { usePhotoManager } from '../hooks/usePhotoManager';
import { PhotoCell } from '../features/photos/PhotoCell';

type PhotoManagerState = ReturnType<typeof usePhotoManager>;

interface PhotoManagerProps {
  manager: PhotoManagerState;
}

export const PhotoManager: React.FC<PhotoManagerProps> = ({ manager }) => {
  const { colors, space, radius } = useTheme();
  const { photos, isLoading, isBusy, error, canAddMore, pick, remove, makePrimary, move } = manager;

  const handleAdd = () => {
    Alert.alert(t('photos.addTitle'), t('photos.addBody'), [
      { text: t('photos.takePhoto'), onPress: () => void pick('camera') },
      { text: t('photos.fromLibrary'), onPress: () => void pick('library') },
      { text: t('photos.cancel'), style: 'cancel' },
    ]);
  };

  const handleDelete = (photoId: string) => {
    Alert.alert(t('photos.deleteTitle'), t('photos.deleteBody'), [
      { text: t('photos.cancel'), style: 'cancel' },
      { text: t('photos.delete'), style: 'destructive', onPress: () => void remove(photoId) },
    ]);
  };

  if (isLoading) {
    return (
      <View style={{ height: 120, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {photos.map((photo, index) => (
          <PhotoCell
            key={photo.id}
            photo={photo}
            index={index}
            total={photos.length}
            busy={isBusy}
            onDelete={handleDelete}
            onMakePrimary={(id) => void makePrimary(id)}
            onMove={(i, delta) => void move(i, delta)}
          />
        ))}

        {canAddMore ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('photos.addLabel')}
            accessibilityState={{ disabled: isBusy }}
            onPress={handleAdd}
            disabled={isBusy}
            style={{
              width: '31%',
              aspectRatio: 3 / 4,
              borderRadius: radius.md,
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: colors.borderStrong,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
              gap: space.xxs,
            }}
          >
            {isBusy ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                <Icon name="plus" size={28} color="textMuted" />
                <Text variant="caption" color="textSecondary">
                  {t('photos.add')}
                </Text>
              </>
            )}
          </PressableScale>
        ) : null}
      </View>

      <Text variant="caption" color="textSecondary" style={{ marginTop: space.xs, textAlign: 'center' }}>
        {t('photos.counter', { count: photos.length, max: MAX_PHOTOS })}
      </Text>
      {isBusy && photos.length > 0 && !canAddMore ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: space.xxs }} />
      ) : null}
      {error ? (
        <Text
          variant="caption"
          color="danger"
          accessibilityRole="alert"
          style={{ marginTop: space.xs, textAlign: 'center' }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
};
