// design: tokens-only
/**
 * Profile checklist (T-116): the completeness items in the server's order, done ones ticked.
 * A row opens the existing edit screen for that item. Refreshes when the screen regains focus.
 */

import React from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, screenGutter, useTheme } from '../../design';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { ChecklistRow } from '../../features/completeness/ChecklistRow';
import { editTargetFor, percentOf } from '../../features/completeness/model';
import { useMyProfile } from '../../features/profile/useMyProfile';

export const ProfileCompletenessScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, space } = useTheme();
  const { state } = useMyProfile();

  if (state.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('profile.loading')} />
      </View>
    );
  }

  const completeness = state.status === 'ready' ? state.profile.completeness : undefined;
  if (!completeness) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: screenGutter }}>
        <Text variant="body" color="textSecondary" style={{ textAlign: 'center' }}>
          {t('completeness.unavailable')}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: screenGutter, paddingBottom: space.xxl }}
    >
      <Text variant="title2" accessibilityRole="header">
        {t('completeness.title', { percent: percentOf(completeness) })}
      </Text>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs, marginBottom: space.sm }}>
        {t('completeness.subtitle')}
      </Text>
      {completeness.items.map((item) => (
        <ChecklistRow
          key={item.key}
          item={item}
          onPress={() => {
            const target = editTargetFor(item.key);
            // Each target's params are exact per screen; the navigator's overloads want them split.
            (navigation.navigate as (screen: string, params?: object) => void)(target.screen, target.params);
          }}
        />
      ))}
    </ScrollView>
  );
};
