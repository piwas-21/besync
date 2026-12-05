/**
 * Shared props of the onboarding steps. The draft lives in the flow, so what a step shows always
 * comes from it and every edit goes back into it: going back and forth never loses an answer.
 */

import type { OnboardingDraft } from '../../../features/onboarding/model';

export interface StepProps {
  draft: OnboardingDraft;
  /** Merges a change into the draft (and, through the flow, into the saved progress). */
  patch: (change: Partial<OnboardingDraft>) => void;
  /** Moves on to the next step. A step calls it once its own work (a server save) went through. */
  onNext: () => void;
}
