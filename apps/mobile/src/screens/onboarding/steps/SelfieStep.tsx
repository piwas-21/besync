// design: tokens-only
/**
 * Selfie Step (optional): a live selfie for the verified badge. "Verify later" skips it with no
 * API call; Discover only needs a photo. The capture and upload are the existing
 * SelfieVerification flow; after it, the user is refreshed so the badge shows up.
 */

import React, { useCallback, useRef } from 'react';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { useToast } from '../../../design';
import { t } from '../../../i18n';
import { useAuth } from '../../../contexts/AuthContext';
import { track } from '../../../services/analytics';
import { SelfieVerification } from '../../verification/SelfieVerification';

export const SelfieStep: React.FC<StepProps> = ({ onNext, onBack, onSkip }) => {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const done = useRef(false);

  const handleSubmitted = useCallback(async () => {
    if (done.current) return;
    done.current = true;
    track('verification_submitted', { method: 'selfie' });
    // The server decides the badge; a failed refresh only delays it, it never blocks onboarding.
    await refreshUser().catch(() => undefined);
    toast.show({ message: t('onboarding.selfie.sent'), tone: 'success' });
    onNext({});
  }, [onNext, refreshUser, toast]);

  return (
    <StepLayout
      icon="safety"
      title={t('onboarding.selfie.title')}
      hint={t('onboarding.selfie.hint')}
      actions={<StepActions onBack={onBack} onSkip={onSkip} skipLabel={t('onboarding.selfie.later')} />}
    >
      <SelfieVerification onSubmitted={() => void handleSubmitted()} />
    </StepLayout>
  );
};
