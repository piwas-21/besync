import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { Button, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { PhotosSection } from '../../photos/grid/PhotosSection';
import { useProfileFields } from '../fields/useProfileFields';
import { AboutYouSection } from './AboutYouSection';
import { EditPreviewTabs, type EditorTab } from './EditPreviewTabs';
import { EditorHeader } from './EditorHeader';
import { LookingForSection } from './LookingForSection';
import { PromptsSection } from './PromptsSection';

type Navigation = NativeStackNavigationProp<RootStackParamList, 'EditProfile'>;

interface Props {
  /** Hook-up point for the Preview tab (the person's public profile); a calm placeholder until then. */
  renderPreview?: () => React.ReactNode;
}

/** The profile editor: header, Edit / Preview tabs, then photos and the grouped field cards. */
export function ProfileEditor({ renderPreview }: Props) {
  const { colors, space } = useTheme();
  const navigation = useNavigation<Navigation>();
  const [tab, setTab] = useState<EditorTab>('edit');
  const { profile, status, retry, reload, save, saveOptimistic } = useProfileFields();

  // Coming back from the prompts screen: its counts changed.
  useEffect(() => {
    const unsubscribe = navigation?.addListener?.('focus', () => void reload());
    return typeof unsubscribe === 'function' ? unsubscribe : undefined;
  }, [navigation, reload]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ marginTop: space.xl }}>
          <EditorHeader onClose={() => navigation.goBack()} />
        </View>
        <EditPreviewTabs value={tab} onChange={setTab} />

        {tab === 'preview' ? (
          <View style={{ marginTop: space.xl }}>
            {renderPreview ? (
              renderPreview()
            ) : (
              <Text variant="body" color="textSecondary" style={{ textAlign: 'center' }}>
                {t('editProfile.preview.soon')}
              </Text>
            )}
          </View>
        ) : null}

        {/* Stays mounted behind the Preview tab so switching back neither reloads photos nor loses state. */}
        <View style={[{ marginTop: space.xl }, tab === 'preview' && { display: 'none' }]}>
          <PhotosSection />
          {status === 'loading' ? (
            <View style={{ paddingVertical: space.xl, alignItems: 'center', gap: space.sm }}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text variant="body" color="textSecondary">
                {t('editProfile.loading')}
              </Text>
            </View>
          ) : null}
          {status === 'error' ? (
            <View style={{ marginTop: space.xl, gap: space.sm, alignItems: 'flex-start' }}>
              <Text variant="body" color="textSecondary" accessibilityRole="alert">
                {t('editProfile.loadFailed')}
              </Text>
              <Button label={t('editProfile.tryAgain')} variant="secondary" size="sm" onPress={() => void retry()} />
            </View>
          ) : null}
          {profile ? (
            <>
              <AboutYouSection profile={profile} save={save} saveOptimistic={saveOptimistic} />
              <LookingForSection profile={profile} saveOptimistic={saveOptimistic} />
              <PromptsSection profile={profile} onOpen={() => navigation.navigate('EditPrompts')} />
            </>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
