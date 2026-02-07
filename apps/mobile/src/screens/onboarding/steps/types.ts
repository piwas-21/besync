/**
 * Shared types and utilities for onboarding steps
 */

import { OnboardingData } from '../OnboardingFlow';

export interface StepProps {
  data: OnboardingData;
  onNext: (data: Partial<OnboardingData>) => void;
  onBack?: () => void;
  onSkip?: () => void;
  onComplete?: () => void;
}
