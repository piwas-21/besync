// design: tokens-only
/**
 * Help hub: a "Get help" tab (emergency info, search, popular articles, topics, contact) and a
 * "Support updates" tab (the user's own reports and where they stand).
 */

import React from 'react';
import { ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PressableScale, Text, minTouchTarget, screenGutter, useTheme } from '../../design';
import { GetHelpTab } from '../../features/help/GetHelpTab';
import { SupportUpdatesTab } from '../../features/help/SupportUpdatesTab';
import type { HelpActionTarget } from '../../features/help/helpTopics';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';

type TabId = 'help' | 'updates';

function Tab({ id, label, active, onPress }: Readonly<{ id: TabId; label: string; active: boolean; onPress: () => void }>) {
  const { colors, space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      testID={`help-tab-${id}`}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: minTouchTarget,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.sm,
        borderBottomWidth: 2,
        borderBottomColor: active ? colors.primary : 'transparent',
      }}
    >
      <Text variant="headline" color={active ? 'primary' : 'textSecondary'}>
        {label}
      </Text>
    </PressableScale>
  );
}

export const HelpSafetyScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, space } = useTheme();
  const [tab, setTab] = React.useState<TabId>('help');

  const onAction = (target: HelpActionTarget) => {
    if (target === 'updates') setTab('updates');
    else navigation.navigate(target);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        accessibilityRole="tablist"
        accessibilityLabel={t('help.tabs.label')}
        style={{
          flexDirection: 'row',
          marginHorizontal: screenGutter,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Tab id="help" label={t('help.tab.help')} active={tab === 'help'} onPress={() => setTab('help')} />
        <Tab id="updates" label={t('help.tab.updates')} active={tab === 'updates'} onPress={() => setTab('updates')} />
      </View>

      {tab === 'help' ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: screenGutter, paddingBottom: space.xxl }}
        >
          <GetHelpTab onAction={onAction} />
        </ScrollView>
      ) : (
        <SupportUpdatesTab />
      )}
    </View>
  );
};
