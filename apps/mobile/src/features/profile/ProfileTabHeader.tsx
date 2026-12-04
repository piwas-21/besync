import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Icon, PressableScale, Text, minTouchTarget, screenGutter, useTheme, type IconName } from '../../design';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';

const ICON_SIZE = 24;

function HeaderIconButton({
  icon,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  testID,
}: Readonly<{
  icon: IconName;
  accessibilityLabel: string;
  accessibilityHint: string;
  onPress: () => void;
  testID: string;
}>) {
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={{ width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={icon} size={ICON_SIZE} />
    </PressableScale>
  );
}

/**
 * The Profile tab's header, the same style as the other tab titles: "Profile" on the left, help
 * and settings as 44pt icon buttons on the right (the last glyph lines up with the 20pt gutter).
 */
export function ProfileTabHeader({ insetTop }: Readonly<{ insetTop: number }>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, space } = useTheme();
  const edge = -(minTouchTarget - ICON_SIZE) / 2;
  return (
    <View
      testID="profile-header"
      style={{
        paddingTop: insetTop,
        paddingHorizontal: screenGutter,
        paddingBottom: space.xs,
        backgroundColor: colors.bg,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.md }}>
        <Text variant="title1" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1 }}>
          {t('tabs.profile.label')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: edge }}>
          <HeaderIconButton
            testID="profile-help"
            icon="help"
            accessibilityLabel={t('help.button')}
            accessibilityHint={t('help.button.hint')}
            onPress={() => navigation.navigate('HelpSafety')}
          />
          <HeaderIconButton
            testID="profile-settings"
            icon="settings"
            accessibilityLabel={t('profile.header.settings')}
            accessibilityHint={t('profile.header.settings.hint')}
            onPress={() => navigation.navigate('Settings')}
          />
        </View>
      </View>
    </View>
  );
}
