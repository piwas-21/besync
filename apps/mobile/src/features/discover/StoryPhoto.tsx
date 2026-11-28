import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Icon, PressableScale, useTheme } from '../../design';

interface Props {
  url: string;
  /** Screen reader description, e.g. "Mila photo 2". */
  label: string;
  /** Shows the heart (a photo like). Leave out when the photo has no id or liking is off. */
  onLike?: () => void;
  likeLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** Laid over the photo, under the heart (the hero puts the scrim and name here). */
  children?: React.ReactNode;
}

const HEART_SIZE = 48;

/** A full-width photo with an optional heart. The heart only exists when liking this photo is possible. */
export function StoryPhoto({ url, label, onLike, likeLabel, style, children }: Props) {
  const { colors, radius, space, reduceMotion, motion } = useTheme();
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: colors.surfaceMuted }, style]}>
      <Image
        source={{ uri: url }}
        accessible
        accessibilityLabel={label}
        contentFit="cover"
        transition={reduceMotion ? 0 : motion.durations.base}
        style={StyleSheet.absoluteFill}
      />
      {children}
      {onLike ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={likeLabel ?? `Like ${label}`}
          onPress={onLike}
          haptic="selection"
          style={{
            position: 'absolute',
            right: space.sm,
            bottom: space.sm,
            width: HEART_SIZE,
            height: HEART_SIZE,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="heart" size={22} color="primary" />
        </PressableScale>
      ) : null}
    </View>
  );
}
