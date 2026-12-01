// design: tokens-only
/**
 * Selfie step (skippable, badge-gated): a live selfie for the verified badge. "Verify later" skips it
 * with no API call; the badge only shows once the check passes. Like every other step, the main
 * action ("Take selfie") is pinned at the bottom; the content is one privacy note on how the check
 * works. Afterwards the user is refreshed so the badge shows up.
 */

import React, { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { StepActions, StepLayout } from './StepLayout';
import { Icon, Text, useTheme, useToast } from '../../../design';
import { t } from '../../../i18n';
import { useAuth } from '../../../contexts/AuthContext';
import { track } from '../../../services/analytics';
import { FormError } from '../../../features/auth/FormError';
import { useSelfieCapture } from '../../../features/verification/useSelfieCapture';
import type { StepProps } from './types';

export const SelfieStep: React.FC<StepProps> = ({ onNext }) => {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const { colors, space, radius } = useTheme();
  const done = useRef(false);

  const handleSubmitted = useCallback(async () => {
    if (done.current) return;
    done.current = true;
    track('verification_submitted', { method: 'selfie' });
    // The server decides the badge; a failed refresh only delays it, it never blocks onboarding.
    await refreshUser().catch(() => undefined);
    toast.show({ message: t('onboarding.selfie.sent'), tone: 'success' });
    onNext();
  }, [onNext, refreshUser, toast]);

  const onSubmitted = useCallback(() => void handleSubmitted(), [handleSubmitted]);
  const { start, isBusy, error } = useSelfieCapture(onSubmitted);

  return (
    <StepLayout
      icon="verified"
      title={t('onboarding.selfie.title')}
      hint={t('onboarding.selfie.hint')}
      actions={
        <StepActions
          onContinue={() => void start()}
          continueLabel={t('verification.selfie.take')}
          loading={isBusy}
          onSkip={onNext}
          skipLabel={t('onboarding.selfie.later')}
        />
      }
    >
      <View style={{ gap: space.md }}>
        <View
          style={{
            flexDirection: 'row',
            gap: space.sm,
            padding: space.md,
            borderRadius: radius.md,
            backgroundColor: colors.surface,
          }}
        >
          <Icon name="lock" size={20} color="textSecondary" />
          <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
            {t('verification.selfie.body')}
          </Text>
        </View>
        {error ? <FormError message={error} /> : null}
      </View>
    </StepLayout>
  );
};
