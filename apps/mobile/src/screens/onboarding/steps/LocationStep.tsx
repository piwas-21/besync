// design: tokens-only
/**
 * Location step: its own screen, with the benefit in one line BEFORE the system prompt (NN/g: ask at
 * the moment of need, benefit first). Declining is fine: the home city from the step before is used.
 * The position is read once and stored on the profile; nothing is tracked in the background.
 */

import React, { useState } from 'react';
import { View } from 'react-native';
import { profileApi } from '../../../api/profile';
import { Icon, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { askForLocation } from '../../../services/location';
import { StepActions, StepLayout } from './StepLayout';
import type { StepProps } from './types';

type Outcome = 'idle' | 'denied' | 'noFix';

export const LocationStep: React.FC<StepProps> = ({ onNext }) => {
  const { space } = useTheme();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>('idle');

  const allow = async () => {
    setBusy(true);
    try {
      const result = await askForLocation();
      if (result.status === 'granted') {
        // Best effort: a failed save never holds up onboarding; Discover falls back to the city.
        await profileApi.updateProfile({ latitude: result.latitude, longitude: result.longitude }).catch(() => undefined);
        onNext();
        return;
      }
      setOutcome(result.status === 'denied' ? 'denied' : 'noFix');
    } finally {
      setBusy(false);
    }
  };

  const answered = outcome !== 'idle';
  return (
    <StepLayout
      icon="location"
      title={t('onboarding.location.title')}
      hint={t('onboarding.location.benefit')}
      actions={
        <StepActions
          onContinue={answered ? onNext : () => void allow()}
          continueLabel={answered ? t('onboarding.continue') : t('onboarding.location.allow')}
          loading={busy}
          onSkip={answered ? undefined : onNext}
          skipLabel={t('onboarding.location.later')}
        />
      }
    >
      {answered ? (
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
          <Icon name="info" size={20} color="textSecondary" />
          <Text variant="body" color="textSecondary" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
            {outcome === 'denied' ? t('onboarding.location.denied') : t('onboarding.location.noFix')}
          </Text>
        </View>
      ) : null}
    </StepLayout>
  );
};
