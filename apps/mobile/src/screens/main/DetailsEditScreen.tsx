// design: tokens-only
/**
 * Profile details v1 (T-115): edit height, job, city, lifestyle, family plans, star sign, languages,
 * interests and "looking for". Saving sends only the changed keys in PATCH /profiles/me. Religion
 * and politics are NOT here: they have their own screen with the consent step.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { minTouchTarget } from '../../design/tokens/layout';
import { Button, Card, Icon, PressableScale, Text, useTheme } from '../../design';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StickySaveBar } from '../../components/StickySaveBar';
import { t, tp } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { fieldLabel } from '../../features/profileDetails/labels';
import { ChoiceField } from '../../features/profileDetails/edit/ChoiceField';
import { DetailsTextFields } from '../../features/profileDetails/edit/DetailsTextFields';
import { InterestPicker } from '../../features/profileDetails/edit/InterestPicker';
import { LanguagePicker } from '../../features/profileDetails/edit/LanguagePicker';
import { LookingForPicker } from '../../features/profileDetails/edit/LookingForPicker';
import type { DetailsSectionKey } from '../../features/profileDetails/edit/sections';
import { useDetailsForm } from '../../features/profileDetails/edit/useDetailsForm';
import { useDiscardGuard } from '../../features/profileDetails/edit/useDiscardGuard';

type Nav = NativeStackNavigationProp<RootStackParamList, 'DetailsEdit'>;

export const DetailsEditScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const target = useRoute<RouteProp<RootStackParamList, 'DetailsEdit'>>().params?.section;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrolledTo = useRef<DetailsSectionKey | null>(null);
  // A header's y inside the content: the target section scrolls into view once, when it is laid out.
  const onSectionLayout = useCallback(
    (key: DetailsSectionKey, event: LayoutChangeEvent) => {
      if (key !== target || scrolledTo.current === key) return;
      scrolledTo.current = key;
      scrollRef.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - 8), animated: false });
    },
    [target],
  );
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const [barHeight, setBarHeight] = useState(0);
  // A saved form is no longer dirty: the guard lifts on the next render, then the effect leaves.
  const [saved, setSaved] = useState(false);
  const d = useDetailsForm(() => setSaved(true));
  useDiscardGuard(d.changeCount > 0 && !saved);
  useEffect(() => {
    if (saved) navigation.goBack();
  }, [saved, navigation]);
  const { options, form } = d;

  if (d.status !== 'ready') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center', padding: space.lg }}>
        {d.status === 'loading' ? (
          <>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text variant="body" color="textSecondary" style={{ marginTop: space.md }}>
              {t('detailsEdit.loading')}
            </Text>
          </>
        ) : (
          <>
            <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginBottom: space.md }}>
              {t('detailsEdit.loadFailed')}
            </Text>
            <Button label={t('detailsEdit.retry')} onPress={() => void d.reload()} />
          </>
        )}
      </View>
    );
  }

  const section = (titleKey: DetailsSectionKey) => (
    <Text
      variant="title2"
      accessibilityRole="header"
      onLayout={(event) => onSectionLayout(titleKey, event)}
      style={{ marginTop: space.lg, marginBottom: space.sm }}
    >
      {t(`detailsEdit.section.${titleKey}` as const)}
    </Text>
  );
  const choice = (field: Parameters<typeof ChoiceField>[0]['field']) => (
    <ChoiceField
      field={field}
      values={options.enums[field]}
      selected={form[field]}
      onChange={(value) => d.setField(field, value)}
    />
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.lg + barHeight + insets.bottom }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('detailsEdit.close')}
            hitSlop={space.xs}
            onPress={() => navigation.goBack()}
            style={{ width: minTouchTarget, height: minTouchTarget, borderRadius: minTouchTarget / 2, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center' }}
          >
            <Icon name="x" size={20} />
          </PressableScale>
          <Text variant="title2" accessibilityRole="header">
            {t('detailsEdit.title')}
          </Text>
          <View style={{ width: minTouchTarget }} />
        </View>
        <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginVertical: space.md }}>
          {t('detailsEdit.subtitle')}
        </Text>

        {section('basics')}
        <DetailsTextFields
          form={form}
          limits={options.limits}
          heightError={d.heightError}
          onHeight={(value) => d.setField('heightCm', value)}
          onText={d.setText}
        />
        {choice('educationLevel')}

        {section('lifestyle')}
        {choice('exercise')}
        {choice('drinking')}
        {choice('smoking')}

        {section('family')}
        {choice('kidsHas')}
        {choice('kidsWants')}

        {section('about')}
        {choice('starSign')}
        <Text variant="label" color="textSecondary" accessibilityRole="header">
          {fieldLabel('languages')}
        </Text>
        <Text variant="caption" color="textMuted" style={{ marginBottom: space.xs }}>
          {t('detailsEdit.languages.hint', { max: options.limits.languages })}
        </Text>
        <LanguagePicker
          codes={options.languages}
          selected={form.languages}
          max={options.limits.languages}
          onToggle={(code) => d.toggle('languages', code)}
        />
        <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginTop: space.lg }}>
          {fieldLabel('interests')}
        </Text>
        <Text variant="caption" color="textMuted" style={{ marginBottom: space.sm }}>
          {t('detailsEdit.interests.hint', { max: options.limits.interests })}
        </Text>
        <InterestPicker
          options={options.interests}
          selected={form.interests}
          max={options.limits.interests}
          onToggle={(key) => d.toggle('interests', key)}
        />
        <Text variant="label" color="textSecondary" accessibilityRole="header" style={{ marginTop: space.lg }}>
          {fieldLabel('lookingFor')}
        </Text>
        <Text variant="caption" color="textMuted" style={{ marginBottom: space.sm }}>
          {t('detailsEdit.lookingFor.hint', { max: options.limits.lookingFor })}
        </Text>
        <LookingForPicker
          keys={options.lookingFor}
          selected={form.lookingFor}
          max={options.limits.lookingFor}
          onToggle={(key) => d.toggle('lookingFor', key)}
        />

        {d.saveError ? (
          <Text variant="body" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ marginTop: space.lg }}>
            {d.saveError}
          </Text>
        ) : null}

        <Card style={{ marginTop: space.xl }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('detailsEdit.private.row.title')}
            accessibilityHint={t('detailsEdit.private.row.hint')}
            onPress={() => navigation.navigate('SensitiveDetails')}
            style={{ minHeight: minTouchTarget, justifyContent: 'center' }}
          >
            <Text variant="headline">{t('detailsEdit.private.row.title')}</Text>
            <Text variant="caption" color="textSecondary">
              {t('detailsEdit.private.row.hint')}
            </Text>
          </PressableScale>
        </Card>
      </ScrollView>
      <StickySaveBar
        label={d.changeCount > 0 ? tp('detailsEdit.save', d.changeCount) : t('detailsEdit.noChanges')}
        disabled={d.changeCount === 0}
        loading={d.saving}
        onHeight={setBarHeight}
        onPress={() => void d.save()}
      />
    </KeyboardAvoidingView>
  );
};
