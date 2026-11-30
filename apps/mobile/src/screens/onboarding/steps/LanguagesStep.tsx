// design: tokens-only
/**
 * Languages Step (optional): up to the server limit, picked from a searchable list.
 */

import React, { useState } from 'react';
import { StepProps } from './types';
import { StepActions, StepLayout } from './StepLayout';
import { t } from '../../../i18n';
import { LanguagePicker } from '../../../features/profileDetails/edit/LanguagePicker';
import { toggleWithLimit } from '../../../features/profileDetails/edit/detailsForm';
import { useProfileOptions } from '../../../features/profileDetails/useProfileOptions';

export const LanguagesStep: React.FC<StepProps> = ({ data, onNext, onBack, onSkip }) => {
  const options = useProfileOptions();
  const [languages, setLanguages] = useState<readonly string[]>(data.languages);
  const max = options.limits.languages;

  return (
    <StepLayout
      icon="languages"
      title={t('detailsEdit.onboarding.languages.title')}
      hint={t('detailsEdit.onboarding.languages.hint', { max })}
      actions={
        <StepActions
          onContinue={() => onNext({ languages })}
          continueLabel={languages.length > 0 ? t('onboarding.continue') : t('detailsEdit.onboarding.languages.continueEmpty')}
          onBack={onBack}
          onSkip={onSkip}
        />
      }
    >
      <LanguagePicker
        codes={options.languages}
        selected={languages}
        max={max}
        onToggle={(code) => setLanguages((prev) => toggleWithLimit(prev, code, max))}
      />
    </StepLayout>
  );
};
