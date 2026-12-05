import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Button, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  url: string;
  /** Screen reader description, e.g. "Mila photo 2". */
  label: string;
  /** Shows the Like button (a photo like). Leave out when the photo has no id or liking is off. */
  onLike?: () => void;
  /** Screen reader label naming the photo ("Like photo 2 of 5"). */
  likeLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Laid over the photo, under the heart (the hero puts the scrim and name here). */
  children?: React.ReactNode;
}

/** A full-width photo with an optional heart. The heart only exists when liking this photo is possible. */
export function StoryPhoto({ url, label, onLike, likeLabel, style, testID, children }: Readonly<Props>) {
  const { colors, space, reduceMotion, motion } = useTheme();
  return (
    <View testID={testID} style={[{ overflow: 'hidden', backgroundColor: colors.surfaceMuted }, style]}>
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
        <View style={{ position: 'absolute', right: space.sm, bottom: space.sm }}>
          {/* Same small labelled button as "Reply" on a prompt; over a photo it needs a solid ground. */}
          <Button
            label={t('discover.story.likeShort')}
            variant="secondary"
            size="sm"
            icon="heart"
            accessibilityLabel={likeLabel ?? t('discover.story.likePhotoFallback')}
            haptic="selection"
            onPress={onLike}
          />
        </View>
      ) : null}
    </View>
  );
}
