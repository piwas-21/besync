// design: tokens-only
/**
 * Interests Step (optional): pick up to the server limit. Skippable; nothing is sent when skipped.
 */

import React, { useState } from 'react';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { t } from '../../../i18n';
import { InterestPicker } from '../../../features/profileDetails/edit/InterestPicker';
import { toggleWithLimit } from '../../../features/profileDetails/edit/detailsForm';
import { useProfileOptions } from '../../../features/profileDetails/useProfileOptions';

export const InterestsStep: React.FC<StepProps> = ({ data, onNext, onBack, onSkip }) => {
  const options = useProfileOptions();
  const [interests, setInterests] = useState<readonly string[]>(data.interests);
  const max = options.limits.interests;

  return (
    <StepLayout
      icon="heart"
      title={t('detailsEdit.onboarding.interests.title')}
      hint={t('detailsEdit.onboarding.interests.hint', { max })}
      actions={
        <StepActions
          onContinue={() => onNext({ interests })}
          continueLabel={interests.length > 0 ? t('onboarding.continue') : t('detailsEdit.onboarding.interests.continueEmpty')}
          onBack={onBack}
          onSkip={onSkip}
        />
      }
    >
      <InterestPicker
        options={options.interests}
        selected={interests}
        max={max}
        onToggle={(key) => setInterests((prev) => toggleWithLimit(prev, key, max))}
      />
    </StepLayout>
  );
};
