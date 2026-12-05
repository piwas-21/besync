import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

interface Props {
  onClose: () => void;
}

const HEADER_HEIGHT = 44;

/**
 * Close (a 44 pt circle) on the left; the title is centred on the same horizontal axis in a box of
 * the same height, so both sit on one centre line whatever the font's own metrics are.
 */
export function EditorHeader({ onClose }: Readonly<Props>) {
  const { colors, space } = useTheme();
  return (
    <View style={{ height: HEADER_HEIGHT, justifyContent: 'center', marginBottom: space.md }}>
      <View
        testID="editor-title-axis"
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: HEADER_HEIGHT + space.xs,
          right: HEADER_HEIGHT + space.xs,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text variant="title2" accessibilityRole="header" numberOfLines={1} style={{ textAlign: 'center' }}>
          {t('editProfile.titleEdit')}
        </Text>
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={{
          width: HEADER_HEIGHT,
          height: HEADER_HEIGHT,
          borderRadius: HEADER_HEIGHT / 2,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Icon name="close" size={20} />
      </PressableScale>
    </View>
  );
}
