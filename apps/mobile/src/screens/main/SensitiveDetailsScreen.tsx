// design: tokens-only
/**
 * Religion and politics (GDPR art. 9, special-category data). Always optional, hidden by default,
 * and only ever saved through PUT /profiles/me/sensitive/:field after the explicit consent step
 * (never in the normal details save). "Remove" erases the value and withdraws consent.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { profileApi, type Profile } from '../../api/profile';
import { minTouchTarget } from '../../design/tokens/layout';
import { Button, Icon, PressableScale, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { SensitiveFieldCard } from '../../features/profileDetails/edit/SensitiveFieldCard';
import { useProfileOptions } from '../../features/profileDetails/useProfileOptions';

type Status = 'loading' | 'ready' | 'failed';

export const SensitiveDetailsScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors, space } = useTheme();
  const options = useProfileOptions();
  const [status, setStatus] = useState<Status>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setProfile(await profileApi.getMyProfile());
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('detailsEdit.close')}
          hitSlop={space.xs}
          onPress={() => navigation.goBack()}
          style={{ width: minTouchTarget, height: minTouchTarget, borderRadius: minTouchTarget / 2, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center' }}
        >
          <Icon name="close" size={20} />
        </PressableScale>
        <Text variant="title2" accessibilityRole="header">
          {t('detailsEdit.sensitive.title')}
        </Text>
        <View style={{ width: minTouchTarget }} />
      </View>
      <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginVertical: space.md }}>
        {t('detailsEdit.sensitive.intro')}
      </Text>

      {status === 'loading' ? <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('detailsEdit.loading')} /> : null}
      {status === 'failed' ? (
        <View style={{ alignItems: 'center', gap: space.md }}>
          <Text variant="body" color="textSecondary" style={{ textAlign: 'center' }}>
            {t('detailsEdit.sensitive.loadFailed')}
          </Text>
          <Button label={t('detailsEdit.retry')} onPress={() => void load()} />
        </View>
      ) : null}
      {status === 'ready' && profile ? (
        <>
          <SensitiveFieldCard
            field="religion"
            values={options.enums.religion}
            initial={{ value: profile.religion ?? null, visible: profile.religionVisible ?? false }}
          />
          <SensitiveFieldCard
            field="politics"
            values={options.enums.politics}
            initial={{ value: profile.politics ?? null, visible: profile.politicsVisible ?? false }}
          />
        </>
      ) : null}
    </ScrollView>
  );
};
