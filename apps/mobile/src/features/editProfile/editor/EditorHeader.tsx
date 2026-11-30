import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

interface Props {
  onClose: () => void;
}

/** Close (44pt) on the left, the screen title centred. */
export function EditorHeader({ onClose }: Props) {
  const { colors, space } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: colors.surface,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <Icon name="close" size={20} />
      </PressableScale>
      <Text variant="title2" accessibilityRole="header">
        {t('editProfile.titleEdit')}
      </Text>
      <View style={{ width: 44 }} />
    </View>
  );
}
