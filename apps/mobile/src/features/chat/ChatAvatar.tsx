import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Text, useTheme } from '../../design';

interface Props {
  name: string;
  photoUrl?: string | null;
  size?: number;
  /** Muted look for a closed chat. */
  dimmed?: boolean;
}

/** Decorative avatar (the row or button around it carries the name for screen readers). */
export function ChatAvatar({ name, photoUrl, size = 52, dimmed = false }: Readonly<Props>) {
  const { colors } = useTheme();
  const shape = { width: size, height: size, borderRadius: size / 2, opacity: dimmed ? 0.6 : 1 };
  if (photoUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={[shape, { backgroundColor: colors.surfaceMuted }]}
        contentFit="cover"
        transition={150}
        accessible={false}
        testID="chat-avatar-photo"
      />
    );
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[shape, { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }]}
    >
      <Text variant="headline" color="onPrimarySoft">
        {name.charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}
