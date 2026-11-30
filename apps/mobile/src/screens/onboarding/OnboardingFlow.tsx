// design: tokens-only
/**
 * BeSync Progressive Onboarding Flow: one question per screen, run after sign-in inside the
 * authenticated RootStack (T-076). Steps: name, birthday, gender, intention (required), bio
 * (skippable), interests, family plans, languages (each skippable; sent with the profile after the
 * photo step), photo (required), selfie (skippable, "Verify later"), done.
 *
 * Intentional, mission-aligned friction; no gamification, urgency or streaks. The step change is a
 * short fade and slide; under Reduce Motion it is an instant switch (nothing slides).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RootStackParamList } from '../../navigation/types';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { track } from '../../services/analytics';

import { NameStep } from './steps/NameStep';
import { BirthdayStep } from './steps/BirthdayStep';
import { GenderStep } from './steps/GenderStep';
import { IntentionStep } from './steps/IntentionStep';
import { BioStep } from './steps/BioStep';
import { InterestsStep } from './steps/InterestsStep';
import { FamilyStep } from './steps/FamilyStep';
import { LanguagesStep } from './steps/LanguagesStep';
import { PhotoStep } from './steps/PhotoStep';
import { SelfieStep } from './steps/SelfieStep';
import { CompletionStep } from './steps/CompletionStep';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

export interface OnboardingData {
  displayName: string;
  dateOfBirth: string;
  gender: string;
  datingMode: string;
  bio: string;
  photoUri: string | null;
  /** Optional profile details (T-115): empty or null when skipped. */
  interests: readonly string[];
  languages: readonly string[];
  kidsWants: string | null;
  kidsHas: string | null;
  /** A details PATCH already went out in this run, so later ones must also clear skipped steps. */
  detailsSent: boolean;
}

const STEPS = [
  { key: 'name', component: NameStep, required: true },
  { key: 'birthday', component: BirthdayStep, required: true },
  { key: 'gender', component: GenderStep, required: true },
  { key: 'intention', component: IntentionStep, required: true },
  { key: 'bio', component: BioStep, required: false },
  { key: 'interests', component: InterestsStep, required: false },
  { key: 'family', component: FamilyStep, required: false },
  { key: 'languages', component: LanguagesStep, required: false },
  { key: 'photo', component: PhotoStep, required: true },
  { key: 'selfie', component: SelfieStep, required: false },
  { key: 'completion', component: CompletionStep, required: false },
] as const;

/** What "Skip" on an optional details step clears, so picks made before going back are not sent. */
const SKIP_CLEARS: Partial<Record<(typeof STEPS)[number]['key'], Partial<OnboardingData>>> = {
  interests: { interests: [] },
  family: { kidsWants: null, kidsHas: null },
  languages: { languages: [] },
};

const LAST = STEPS.length - 1;
/** The completion screen is not a question, so it is not counted. */
const TOTAL_QUESTIONS = STEPS.length - 1;
const SLIDE_DISTANCE = 24;

const EMPTY_DATA: OnboardingData = {
  displayName: '',
  dateOfBirth: '',
  gender: '',
  datingMode: '',
  bio: '',
  photoUri: null,
  interests: [],
  languages: [],
  kidsWants: null,
  kidsHas: null,
  detailsSent: false,
};

export const OnboardingFlow: React.FC<Props> = ({ navigation }) => {
  const { colors, space, radius, reduceMotion, motion } = useTheme();
  const insets = useSafeAreaInsets();
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<OnboardingData>(EMPTY_DATA);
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

  const goTo = useCallback(
    (direction: 1 | -1) => {
      setCurrentStep((prev) => Math.min(LAST, Math.max(0, prev + direction)));
      animateIn(direction);
    },
    [animateIn],
  );

  const handleNext = useCallback(
    (data: Partial<OnboardingData>) => {
      setFormData((prev) => ({ ...prev, ...data }));
      if (currentStep < LAST) goTo(1);
    },
    [currentStep, goTo],
  );

  const handleBack = useCallback(() => {
    if (currentStep > 0) goTo(-1);
  }, [currentStep, goTo]);

  // Android hardware back steps back inside the flow; it never pops the Onboarding route.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack]);

  const handleSkip = useCallback(() => {
    const clears = SKIP_CLEARS[STEPS[currentStep].key];
    if (clears) setFormData((prev) => ({ ...prev, ...clears }));
    if (currentStep < LAST) goTo(1);
  }, [currentStep, goTo]);

  const handleComplete = useCallback(() => {
    track('onboarding_completed');
    navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
  }, [navigation]);

  const step = STEPS[currentStep];
  const CurrentStepComponent = step.component;
  const isCompletionStep = currentStep === LAST;
  const progressLabel = t('onboarding.progress', { current: currentStep + 1, total: TOTAL_QUESTIONS });

  return (
    <View style={[styles.container, { backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {!isCompletionStep && (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={progressLabel}
          accessibilityValue={{ min: 1, max: TOTAL_QUESTIONS, now: currentStep + 1 }}
          style={[styles.progress, { paddingHorizontal: space.lg, paddingTop: space.md, gap: space.md }]}
        >
          <View style={[styles.track, { gap: space.xxs }]}>
            {Array.from({ length: TOTAL_QUESTIONS }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.segment,
                  { borderRadius: radius.full, backgroundColor: i <= currentStep ? colors.primary : colors.border },
                ]}
              />
            ))}
          </View>
          <Text variant="caption" color="textSecondary">
            {progressLabel}
          </Text>
        </View>
      )}

      <Animated.View style={[styles.flex, { opacity, transform: [{ translateX: slide }] }]}>
        <CurrentStepComponent
          key={step.key}
          data={formData}
          onNext={handleNext}
          onBack={currentStep > 0 ? handleBack : undefined}
          onSkip={step.required ? undefined : handleSkip}
          onComplete={isCompletionStep ? handleComplete : undefined}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  progress: { flexDirection: 'row', alignItems: 'center' },
  track: { flex: 1, flexDirection: 'row' },
  segment: { flex: 1, height: 4 },
});
