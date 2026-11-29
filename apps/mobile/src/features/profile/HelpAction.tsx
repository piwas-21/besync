import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Icon, PressableScale, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';

/** Top-right help icon on Profile; opens the Help & safety centre. */
export function HelpAction() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { space } = useTheme();
  return (
    <View style={{ alignItems: 'flex-end', marginBottom: space.xs }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('help.button')}
        accessibilityHint={t('help.button.hint')}
        onPress={() => navigation.navigate('HelpSafety')}
        style={{ minWidth: minTouchTarget, minHeight: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="help-circle" size={24} color="primary" />
      </PressableScale>
    </View>
  );
}
