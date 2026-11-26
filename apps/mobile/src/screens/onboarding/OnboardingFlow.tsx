/**
 * BeSync Progressive Onboarding Flow
 * Single-question-per-screen pattern (4/5 competitors use this)
 * 
 * Quality Gate Enhancement: BeSync uses intentional friction with 
 * mission-aligned microcopy. Each step feels purposeful, not tedious.
 * Anti-dopamine: No gamification, no urgency, no manipulation.
 */

import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Animated,
  Dimensions,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../navigation/types';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { track } from '../../services/analytics';

// Step components
import { NameStep } from './steps/NameStep';
import { BirthdayStep } from './steps/BirthdayStep';
import { GenderStep } from './steps/GenderStep';
import { IntentionStep } from './steps/IntentionStep';
import { BioStep } from './steps/BioStep';
import { PhotoStep } from './steps/PhotoStep';
import { CompletionStep } from './steps/CompletionStep';

type Props = NativeStackScreenProps<AuthStackParamList, 'Onboarding'>;

export interface OnboardingData {
  displayName: string;
  dateOfBirth: string;
  gender: string;
  datingMode: string;
  bio: string;
  photoUri: string | null;
}

const STEPS = [
  { key: 'name', component: NameStep, required: true },
  { key: 'birthday', component: BirthdayStep, required: true },
  { key: 'gender', component: GenderStep, required: true },
  { key: 'intention', component: IntentionStep, required: true },
  { key: 'bio', component: BioStep, required: false },
  { key: 'photo', component: PhotoStep, required: true },
  { key: 'completion', component: CompletionStep, required: false },
] as const;

const { width } = Dimensions.get('window');

export const OnboardingFlow: React.FC<Props> = ({ navigation }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<OnboardingData>({
    displayName: '',
    dateOfBirth: '',
    gender: '',
    datingMode: '',
    bio: '',
    photoUri: null,
  });

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  const totalSteps = STEPS.length - 1; // Exclude completion from count

  const animateTransition = useCallback((direction: 'next' | 'back') => {
    const toValue = direction === 'next' ? -width : width;
    
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: toValue * 0.3,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      slideAnim.setValue(direction === 'next' ? width * 0.3 : -width * 0.3);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    });
  }, [fadeAnim, slideAnim]);

  const handleNext = useCallback((data: Partial<OnboardingData>) => {
    setFormData(prev => ({ ...prev, ...data }));
    
    if (currentStep < STEPS.length - 1) {
      animateTransition('next');
      setCurrentStep(prev => prev + 1);
    }
  }, [currentStep, animateTransition]);

  const handleBack = useCallback(() => {
    if (currentStep > 0) {
      animateTransition('back');
      setCurrentStep(prev => prev - 1);
    }
  }, [currentStep, animateTransition]);

  const handleSkip = useCallback(() => {
    if (currentStep < STEPS.length - 1) {
      animateTransition('next');
      setCurrentStep(prev => prev + 1);
    }
  }, [currentStep, animateTransition]);

  const handleComplete = useCallback(() => {
    track('onboarding_completed');
    // Navigate to main app — profile will be created via API
    // The AuthContext will handle the transition
    navigation.getParent()?.reset({
      index: 0,
      routes: [{ name: 'Main' as never }],
    });
  }, [navigation]);

  const CurrentStepComponent = STEPS[currentStep].component;
  const isCompletionStep = currentStep === STEPS.length - 1;
  const isSkippable = !STEPS[currentStep].required;

  return (
    <SafeAreaView style={styles.container}>
      {/* Progress Indicator (not shown on completion) */}
      {!isCompletionStep && (
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            {Array.from({ length: totalSteps }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.progressDot,
                  i <= currentStep && styles.progressDotActive,
                  i < currentStep && styles.progressDotComplete,
                ]}
              />
            ))}
          </View>
          <Text style={styles.stepCounter}>
            {currentStep + 1} of {totalSteps}
          </Text>
        </View>
      )}

      {/* Step Content */}
      <Animated.View
        style={[
          styles.stepContent,
          {
            opacity: fadeAnim,
            transform: [{ translateX: slideAnim }],
          },
        ]}
      >
        <CurrentStepComponent
          data={formData}
          onNext={handleNext}
          onBack={currentStep > 0 ? handleBack : undefined}
          onSkip={isSkippable ? handleSkip : undefined}
          onComplete={isCompletionStep ? handleComplete : undefined}
        />
      </Animated.View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  progressBar: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
  },
  progressDot: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceLight,
  },
  progressDotActive: {
    backgroundColor: COLORS.primary,
  },
  progressDotComplete: {
    backgroundColor: COLORS.primaryLight,
  },
  stepCounter: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    marginLeft: SPACING.md,
  },
  stepContent: {
    flex: 1,
  },
});

export default OnboardingFlow;
