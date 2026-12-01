// design: tokens-only
/**
 * BeSync onboarding (T-220): a required core of nine short questions, run after sign-in inside the
 * authenticated RootStack (T-076), then the person's own card. Everything else is "complete later" in
 * the profile editor.
 *
 *   About you: name and birthday, gender, intention · Photos (3 or more) · Prompts (3) ·
 *   Basics: height, city and family plans, location · Verify: selfie (skippable) · own-card preview.
 *
 * Progress survives an app kill: the step and the draft are saved per account and resumed. Going back
 * never loses input, because every step reads and writes the one draft. Mission-aligned friction, no
 * gamification, urgency or streaks. The step change is a short fade and slide; under Reduce Motion it
 * is an instant switch.
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, BackHandler, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../../navigation/types';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../design';
import { t } from '../../i18n';
import { track } from '../../services/analytics';
import { PREVIEW_INDEX, STEPS, type StepKey } from '../../features/onboarding/model';
import { useOnboardingProgress } from '../../features/onboarding/useOnboardingProgress';
import { OnboardingProgress } from './OnboardingProgress';
import { AboutStep } from './steps/AboutStep';
import { GenderStep } from './steps/GenderStep';
import { IntentionStep } from './steps/IntentionStep';
import { PhotoStep } from './steps/PhotoStep';
import { PromptsStep } from './steps/PromptsStep';
import { HeightStep } from './steps/HeightStep';
import { PlaceStep } from './steps/PlaceStep';
import { LocationStep } from './steps/LocationStep';
import { SelfieStep } from './steps/SelfieStep';
import { PreviewStep, type PreviewChoice } from './steps/PreviewStep';
import type { StepProps } from './steps/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

const QUESTION_STEPS: Record<Exclude<StepKey, 'preview'>, React.ComponentType<StepProps>> = {
  about: AboutStep,
  gender: GenderStep,
  intention: IntentionStep,
  photos: PhotoStep,
  prompts: PromptsStep,
  height: HeightStep,
  place: PlaceStep,
  location: LocationStep,
  selfie: SelfieStep,
};

const SLIDE_DISTANCE = 24;

export const OnboardingFlow: React.FC<Props> = ({ navigation }) => {
  const { colors, reduceMotion, motion } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const progress = useOnboardingProgress(user?.id === undefined ? undefined : String(user.id));
  const { ready, stepIndex, draft, patch, goTo, finish } = progress;
  const opacity = useRef(new Animated.Value(1)).current;
  const slide = useRef(new Animated.Value(0)).current;

  const animateIn = useCallback(
    (direction: 1 | -1) => {
      if (reduceMotion) return;
      opacity.setValue(0);
      slide.setValue(SLIDE_DISTANCE * direction);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: motion.durations.base, useNativeDriver: true }),
        Animated.timing(slide, { toValue: 0, duration: motion.durations.base, useNativeDriver: true }),
      ]).start();
    },
    [reduceMotion, motion, opacity, slide],
  );

  const handleNext = useCallback(() => {
    if (stepIndex >= PREVIEW_INDEX) return;
    goTo(stepIndex + 1);
    animateIn(1);
  }, [stepIndex, goTo, animateIn]);

  const handleBack = useCallback(() => {
    if (stepIndex <= 0) return;
    goTo(stepIndex - 1);
    animateIn(-1);
  }, [stepIndex, goTo, animateIn]);

  // Android hardware back steps back inside the flow. On the first question it is left to the system
  // (leave the app, or the screen below), as people expect; the progress is saved per account.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stepIndex <= 0) return false;
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack, stepIndex]);

  const handleFinish = useCallback(
    async (choice: PreviewChoice) => {
      await finish();
      track('onboarding_completed');
      navigation.reset(
        choice === 'editor'
          ? { index: 1, routes: [{ name: 'Main' }, { name: 'EditProfile', params: { mode: 'edit' } }] }
          : { index: 0, routes: [{ name: 'Main' }] },
      );
    },
    [finish, navigation],
  );

  const step = STEPS[stepIndex]!;
  const isPreview = step.key === 'preview';
  const Question = isPreview ? null : QUESTION_STEPS[step.key as Exclude<StepKey, 'preview'>];

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {!ready ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} accessibilityLabel={t('onboarding.loading')} />
        </View>
      ) : (
        <>
          {isPreview ? null : <OnboardingProgress stepIndex={stepIndex} onBack={stepIndex > 0 ? handleBack : undefined} />}
          <Animated.View style={[styles.flex, { opacity, transform: [{ translateX: slide }] }]}>
            {Question ? (
              <Question key={step.key} draft={draft} patch={patch} onNext={handleNext} />
            ) : (
              <PreviewStep onFinish={(choice) => void handleFinish(choice)} />
            )}
          </Animated.View>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
