/**
 * Shared props of the onboarding steps.
 */

import { OnboardingData } from '../OnboardingFlow';

export interface StepProps {
  data: OnboardingData;
  onNext: (data: Partial<OnboardingData>) => void;
  onBack?: () => void;
  /** Present only on optional steps (bio, selfie). */
  onSkip?: () => void;
  onComplete?: () => void;
}
