import React from 'react';
import { INTENTION_OPTIONS, type DatingMode } from '../../../constants/intentionBadge';
import { t, type TranslationKey } from '../../../i18n';
import { OptionList, type ChoiceOption } from './OptionList';

/** The six intentions with their label and one-line description (no emoji). */
export function intentionChoices(): ChoiceOption[] {
  return INTENTION_OPTIONS.map(({ value }) => ({
    value,
    label: t(`onboarding.intention.${value}.label` as TranslationKey),
    description: t(`onboarding.intention.${value}.description` as TranslationKey),
  }));
}

interface Props {
  value: DatingMode | null;
  onChange: (mode: DatingMode) => void;
}

/** The "Looking for" radio list used by the create form (the editor shows the same options in a sheet). */
export function IntentionOptionList({ value, onChange }: Readonly<Props>) {
  return (
    <OptionList options={intentionChoices()} selected={value} onSelect={(next) => onChange(next as DatingMode)} />
  );
}
