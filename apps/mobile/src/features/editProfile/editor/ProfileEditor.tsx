import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/types';
import { useAuth } from '../../../contexts/AuthContext';
import { Button, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { PhotosSection } from '../../photos/grid/PhotosSection';
import { useProfileFields } from '../fields/useProfileFields';
import { CoachingSection } from '../coaching/CoachingSection';
import { AboutYouSection } from './AboutYouSection';
import { AnchorContext, type EditProfileParams } from './anchors';
import { EditPreviewTabs, type EditorTab } from './EditPreviewTabs';
import { EditorHeader } from './EditorHeader';
import { HighlightFlash } from './HighlightFlash';
import { LookingForSection } from './LookingForSection';
import { MattersSection } from './MattersSection';
import { PreviewTab } from './PreviewTab';
import { PrivateDetailsSection } from './PrivateDetailsSection';
import { PromptsSection } from './PromptsSection';
import { useEditorAnchors } from './useEditorAnchors';
import { usePreviewProfile } from './usePreviewProfile';
import { VerificationSection } from './VerificationSection';
import { VitalsSection } from './VitalsSection';

type Navigation = NativeStackNavigationProp<RootStackParamList, 'EditProfile'>;

interface Props {
  /** The EditProfile route params: `focus` scrolls to a row or section and flashes it. */
  params?: EditProfileParams;
}

/** The profile editor: header, Edit / Preview tabs, then photos and the grouped field cards. */
export function ProfileEditor({ params }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const [tab, setTab] = useState<EditorTab>('edit');
  const { profile, status, savedCount, retry, reload, save, saveOptimistic } = useProfileFields();
  // Things that change the public profile without going through `save`: photos, prompts.
  const [otherChanges, setOtherChanges] = useState(0);
  const noteChange = useCallback(() => setOtherChanges((n) => n + 1), []);
  // How many photos the grid shows now (the coaching card counts them); unknown until the grid loads.
  const [photoCount, setPhotoCount] = useState<number | undefined>(undefined);
  const preview = usePreviewProfile(user?.id, savedCount + otherChanges, tab === 'preview');

  const commitPhotos = useRef<(() => Promise<void>) | null>(null);
  // The Preview must not show a photo whose removal is still waiting out its Undo window.
  // A slow commit must not switch tabs after a later tap chose another tab: only the newest request applies.
  const tabRequest = useRef(0);
  const changeTab = useCallback(async (next: EditorTab) => {
    tabRequest.current += 1;
    const request = tabRequest.current;
    if (next === 'preview') await commitPhotos.current?.();
    if (request === tabRequest.current) setTab(next);
  }, []);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollTo = useCallback((y: number) => scrollRef.current?.scrollTo({ y, animated: false }), []);
  const anchors = useEditorAnchors(params, scrollTo);
  const anchorValue = useMemo(
    () => ({ highlight: anchors.highlight, report: anchors.report }),
    [anchors.highlight, anchors.report],
  );

  // Coming back from the prompts screen: its counts changed.
  useEffect(() => {
    const unsubscribe = navigation?.addListener?.('focus', () => {
      noteChange();
      void reload();
    });
    return typeof unsubscribe === 'function' ? unsubscribe : undefined;
  }, [navigation, reload, noteChange]);

  const photosY = useRef(0);
  const onPhotosLayout = (event: LayoutChangeEvent) => {
    photosY.current = event.nativeEvent.layout.y;
    anchors.report('photos', () => photosY.current);
  };

  return (
    <AnchorContext.Provider value={anchorValue}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ paddingHorizontal: space.lg, paddingTop: space.xl }}>
          <EditorHeader onClose={() => navigation.goBack()} />
          <EditPreviewTabs value={tab} onChange={(next) => void changeTab(next)} />
        </View>

        {tab === 'preview' ? (
          <PreviewTab story={preview.story} status={preview.status} onRetry={() => void preview.retry()} />
        ) : null}

        {/* Stays mounted behind the Preview tab so switching back neither reloads photos nor loses state. */}
        <ScrollView
          ref={scrollRef}
          style={tab === 'preview' ? { display: 'none' } : { flex: 1, backgroundColor: colors.bg }}
          contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.xxl }}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={anchors.onUserScroll}
        >
          <View testID="section-photos" onLayout={onPhotosLayout}>
            <HighlightFlash active={anchors.highlight === 'photos'} borderRadius={radius.md} />
            <PhotosSection onChanged={noteChange} onCountChange={setPhotoCount} commitRef={commitPhotos} />
          </View>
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
              <CoachingSection profile={profile} photoCount={photoCount} userId={user?.id} onJump={anchors.jump} />
              <AboutYouSection profile={profile} save={save} saveOptimistic={saveOptimistic} />
              <VitalsSection profile={profile} save={save} saveOptimistic={saveOptimistic} />
              <LookingForSection profile={profile} save={save} saveOptimistic={saveOptimistic} />
              <MattersSection profile={profile} save={save} saveOptimistic={saveOptimistic} />
              <PromptsSection profile={profile} onOpen={() => navigation.navigate('EditPrompts')} />
              <VerificationSection onOpen={() => navigation.navigate('Verification')} />
              <PrivateDetailsSection onOpen={() => navigation.navigate('SensitiveDetails')} />
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </AnchorContext.Provider>
  );
}
