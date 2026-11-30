// design: tokens-only
/**
 * Family Step (optional): family plans (kidsWants), and optionally whether the person has kids.
 */

import React, { useState } from 'react';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { t } from '../../../i18n';
import { ChoiceField } from '../../../features/profileDetails/edit/ChoiceField';
import { useProfileOptions } from '../../../features/profileDetails/useProfileOptions';

export const FamilyStep: React.FC<StepProps> = ({ data, onNext, onBack, onSkip }) => {
  const options = useProfileOptions();
  const [kidsWants, setKidsWants] = useState<string | null>(data.kidsWants);
  const [kidsHas, setKidsHas] = useState<string | null>(data.kidsHas);
  const answered = kidsWants !== null || kidsHas !== null;

  return (
    <StepLayout
      icon="family"
      title={t('detailsEdit.onboarding.family.title')}
      hint={t('detailsEdit.onboarding.family.hint')}
      actions={
        <StepActions
          onContinue={() => onNext({ kidsWants, kidsHas })}
          continueLabel={answered ? t('onboarding.continue') : t('detailsEdit.onboarding.family.continueEmpty')}
          onBack={onBack}
          onSkip={onSkip}
        />
      }
    >
      <ChoiceField field="kidsWants" values={options.enums.kidsWants} selected={kidsWants} onChange={setKidsWants} />
      <ChoiceField field="kidsHas" values={options.enums.kidsHas} selected={kidsHas} onChange={setKidsHas} />
    </StepLayout>
  );
};
