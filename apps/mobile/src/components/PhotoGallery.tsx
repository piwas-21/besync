/**
 * Photo Gallery Component
 *
 * R2.4: Reusable horizontal photo carousel for profile cards and detail views.
 * Supports: primary photo badge, photo count indicator, placeholder state.
 */

import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  Dimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../constants';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Photo {
  url: string;
  isPrimary?: boolean;
  order?: number;
}

interface PhotoGalleryProps {
  photos: Photo[];
  width?: number;
  height?: number;
  borderRadius?: number;
  showIndicator?: boolean;
}

export const PhotoGallery: React.FC<PhotoGalleryProps> = ({
  photos,
  width = SCREEN_WIDTH - 40,
  height = 360,
  borderRadius = 16,
  showIndicator = true,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const contentOffset = event.nativeEvent.contentOffset.x;
    const index = Math.round(contentOffset / width);
    setActiveIndex(index);
  };

  if (!photos || photos.length === 0) {
    return (
      <View style={[styles.placeholder, { width, height, borderRadius }]}>
        <Text style={styles.placeholderEmoji}>📷</Text>
        <Text style={styles.placeholderText}>No photos yet</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { width, borderRadius }]}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={[{ borderRadius }]}
      >
        {photos.map((photo, index) => (
          <Image
            key={index}
            source={{ uri: photo.url }}
            style={[styles.image, { width, height }]}
            resizeMode="cover"
          />
        ))}
      </ScrollView>

      {/* Photo count indicator */}
      {showIndicator && photos.length > 1 && (
        <View style={styles.indicatorContainer}>
          {photos.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                index === activeIndex && styles.dotActive,
              ]}
            />
          ))}
        </View>
      )}

      {/* Photo count badge */}
      {photos.length > 1 && (
        <View style={styles.countBadge}>
          <Text style={styles.countText}>
            {activeIndex + 1}/{photos.length}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    backgroundColor: COLORS.surface,
  },
  placeholder: {
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  placeholderEmoji: {
    fontSize: 48,
    opacity: 0.3,
    marginBottom: SPACING.sm,
  },
  placeholderText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
  indicatorContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  dotActive: {
    backgroundColor: '#FFFFFF',
    width: 18,
  },
  countBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  countText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});

export default PhotoGallery;
