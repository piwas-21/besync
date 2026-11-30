// design: tokens-only
import React from 'react';
import { Text } from '../../../design';
import { t } from '../../../i18n';
import { ProfileField } from '../../editProfile/ProfileField';
import { fieldLabel } from '../labels';
import type { ProfileOptions } from '../types';
import type { DetailsForm } from './detailsForm';

interface Props {
  form: DetailsForm;
  limits: ProfileOptions['limits'];
  heightError: boolean;
  onHeight: (value: string) => void;
  onText: (field: 'jobTitle' | 'homeCity', value: string, max: number) => void;
}

/** Height, job and home city. Height is digits only; it is turned into a number when saving. */
export function DetailsTextFields({ form, limits, heightError, onHeight, onText }: Props) {
  return (
    <>
      <ProfileField
        label={fieldLabel('heightCm')}
        accessibilityLabel={fieldLabel('heightCm')}
        value={form.heightCm}
        onChangeText={(text) => onHeight(text.replace(/[^\d]/g, '').slice(0, 3))}
        placeholder={t('detailsEdit.height.placeholder')}
        keyboardType="number-pad"
        maxLength={3}
        error={heightError ? t('detailsEdit.height.invalid', limits.heightCm) : undefined}
      />
      <ProfileField
        label={fieldLabel('jobTitle')}
        accessibilityLabel={fieldLabel('jobTitle')}
        value={form.jobTitle}
        onChangeText={(text) => onText('jobTitle', text, limits.jobTitle)}
        placeholder={t('detailsEdit.job.placeholder')}
        autoCapitalize="sentences"
        footer={<Counter text={form.jobTitle} max={limits.jobTitle} />}
      />
      <ProfileField
        label={fieldLabel('homeCity')}
        accessibilityLabel={fieldLabel('homeCity')}
        value={form.homeCity}
        onChangeText={(text) => onText('homeCity', text, limits.homeCity)}
        placeholder={t('detailsEdit.city.placeholder')}
        autoCapitalize="words"
        footer={<Counter text={form.homeCity} max={limits.homeCity} />}
      />
    </>
  );
}

function Counter({ text, max }: { text: string; max: number }) {
  const count = Array.from(text).length;
  return (
    <Text variant="caption" color={count >= max ? 'danger' : 'textMuted'} style={{ textAlign: 'right' }}>
      {t('detailsEdit.counter', { count, max })}
    </Text>
  );
}
