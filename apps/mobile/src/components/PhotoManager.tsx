/**
 * PhotoManager
 * Editable photo grid (max 6): add from library/camera, delete, reorder, set primary.
 * Presentational; state lives in usePhotoManager.
 */

import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';
import { MAX_PHOTOS } from '../api/photos';
import { usePhotoManager } from '../hooks/usePhotoManager';

type PhotoManagerState = ReturnType<typeof usePhotoManager>;

interface PhotoManagerProps {
  manager: PhotoManagerState;
}

export const PhotoManager: React.FC<PhotoManagerProps> = ({ manager }) => {
  const { photos, isLoading, isBusy, error, canAddMore, pick, remove, makePrimary, move } = manager;

  const handleAdd = () => {
    Alert.alert('Add photo', 'Choose a source', [
      { text: 'Take photo', onPress: () => void pick('camera') },
      { text: 'Choose from library', onPress: () => void pick('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleDelete = (photoId: string) => {
    Alert.alert('Delete photo', 'Remove this photo from your profile?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove(photoId) },
    ]);
  };

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View>
      <View style={styles.grid}>
        {photos.map((photo, index) => (
          <View key={photo.id} style={styles.cell}>
            <Image
              source={{ uri: photo.url }}
              style={styles.image}
              resizeMode="cover"
              accessibilityLabel={`Profile photo ${index + 1}`}
            />
            {photo.isPrimary && (
              <View style={styles.primaryBadge}>
                <Text style={styles.primaryText}>Main</Text>
              </View>
            )}
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.deleteButton}
              onPress={() => handleDelete(photo.id)}
              disabled={isBusy}
              accessibilityLabel={`Delete photo ${index + 1} of ${photos.length}`}
              accessibilityState={{ disabled: isBusy }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.deleteText}>✕</Text>
            </TouchableOpacity>
            <View style={styles.controls}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => void move(index, -1)}
                disabled={isBusy || index === 0}
                style={[styles.controlButton, index === 0 && styles.controlDisabled]}
                accessibilityLabel={`Move photo ${index + 1} left`}
                accessibilityState={{ disabled: isBusy || index === 0 }}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Text style={styles.controlText}>◀</Text>
              </TouchableOpacity>
              {!photo.isPrimary && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => void makePrimary(photo.id)}
                  disabled={isBusy}
                  style={styles.controlButton}
                  accessibilityLabel={`Make photo ${index + 1} the main photo`}
                  accessibilityState={{ disabled: isBusy }}
                  hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                >
                  <Text style={styles.controlText}>★</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => void move(index, 1)}
                disabled={isBusy || index === photos.length - 1}
                style={[
                  styles.controlButton,
                  index === photos.length - 1 && styles.controlDisabled,
                ]}
                accessibilityLabel={`Move photo ${index + 1} right`}
                accessibilityState={{ disabled: isBusy || index === photos.length - 1 }}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Text style={styles.controlText}>▶</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        {canAddMore && (
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.cell, styles.addCell]}
            onPress={handleAdd}
            disabled={isBusy}
            accessibilityLabel="Add a photo"
          >
            {isBusy ? (
              <ActivityIndicator color={COLORS.primary} />
            ) : (
              <>
                <Text style={styles.addIcon}>+</Text>
                <Text style={styles.addText}>Add photo</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.counter}>
        {photos.length}/{MAX_PHOTOS} photos
      </Text>
      {isBusy && photos.length > 0 && !canAddMore && (
        <ActivityIndicator color={COLORS.primary} style={styles.inlineSpinner} />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  loading: {
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  cell: {
    width: '31%',
    aspectRatio: 3 / 4,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  addCell: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addIcon: {
    fontSize: 32,
    color: COLORS.textMuted,
    fontWeight: '300',
  },
  addText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
  },
  primaryBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  primaryText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  deleteButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteText: {
    color: '#FFFFFF',
    fontSize: 12,
  },
  controls: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  controlButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlDisabled: {
    opacity: 0.3,
  },
  controlText: {
    color: '#FFFFFF',
    fontSize: 11,
  },
  counter: {
    marginTop: SPACING.sm,
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  inlineSpinner: {
    marginTop: SPACING.xs,
  },
  error: {
    marginTop: SPACING.sm,
    fontSize: FONT_SIZES.xs,
    color: COLORS.error,
    textAlign: 'center',
  },
});

export default PhotoManager;
