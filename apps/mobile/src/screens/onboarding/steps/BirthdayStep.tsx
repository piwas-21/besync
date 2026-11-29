// design: tokens-only
/**
 * Birthday Step: "When's your birthday?" Hard-gates 18+ (legal requirement).
 */

import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { StepProps } from './types';
import { FieldError, StepActions, StepLayout, useFieldStyle } from './StepLayout';
import { Text, useTheme } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';

const MIN_YEAR = 1920;
const MAX_YEAR = 2020;
const ADULT_AGE = 18;

const digits = (text: string, max: number): string => text.replace(/\D/g, '').slice(0, max);

function isUnderAge(dob: Date, today: Date): boolean {
  const age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  return (
    age < ADULT_AGE ||
    (age === ADULT_AGE && (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())))
  );
}

interface FieldProps {
  label: TranslationKey;
  a11y: TranslationKey;
  placeholder: TranslationKey;
  value: string;
  maxLength: number;
  onChange: (text: string) => void;
  hasError: boolean;
  wide?: boolean;
  autoFocus?: boolean;
}

function DateField({ label, a11y, placeholder, value, maxLength, onChange, hasError, wide, autoFocus }: FieldProps) {
  const { colors, space } = useTheme();
  const fieldStyle = useFieldStyle(hasError);
  return (
    <View style={wide ? styles.wide : styles.narrow}>
      <Text variant="label" color="textSecondary" style={[styles.center, { marginBottom: space.xxs }]}>
        {t(label)}
      </Text>
      <TextInput
        accessibilityLabel={t(a11y)}
        style={fieldStyle}
        placeholder={t(placeholder)}
        placeholderTextColor={colors.textMuted}
        value={value}
        onChangeText={(text) => onChange(digits(text, maxLength))}
        keyboardType="number-pad"
        maxLength={maxLength}
        autoFocus={autoFocus}
      />
    </View>
  );
}

export const BirthdayStep: React.FC<StepProps> = ({ onNext, onBack }) => {
  const { space } = useTheme();
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [error, setError] = useState('');

  const handleContinue = () => {
    const d = parseInt(day, 10);
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    if (!d || !m || !y || d < 1 || d > 31 || m < 1 || m > 12 || y < MIN_YEAR || y > MAX_YEAR) {
      setError(t('onboarding.birthday.invalid'));
      return;
    }
    if (isUnderAge(new Date(y, m - 1, d), new Date())) {
      setError(t('onboarding.birthday.under18'));
      return;
    }
    onNext({ dateOfBirth: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
  };

  const change = (setter: (v: string) => void) => (text: string) => {
    setter(text);
    setError('');
  };
  const isValid = day.length > 0 && month.length > 0 && year.length === 4;
  const hasError = error !== '';

  return (
    <StepLayout
      icon="gift"
      title={t('onboarding.birthday.title')}
      hint={t('onboarding.birthday.hint')}
      actions={<StepActions onContinue={handleContinue} continueDisabled={!isValid} onBack={onBack} />}
    >
      <View style={[styles.row, { gap: space.sm }]}>
        <DateField
          label="onboarding.birthday.day"
          a11y="onboarding.birthday.dayLabel"
          placeholder="onboarding.birthday.dayPlaceholder"
          value={day}
          maxLength={2}
          onChange={change(setDay)}
          hasError={hasError}
          autoFocus
        />
        <DateField
          label="onboarding.birthday.month"
          a11y="onboarding.birthday.monthLabel"
          placeholder="onboarding.birthday.monthPlaceholder"
          value={month}
          maxLength={2}
          onChange={change(setMonth)}
          hasError={hasError}
        />
        <DateField
          label="onboarding.birthday.year"
          a11y="onboarding.birthday.yearLabel"
          placeholder="onboarding.birthday.yearPlaceholder"
          value={year}
          maxLength={4}
          onChange={change(setYear)}
          hasError={hasError}
          wide
        />
      </View>
      <FieldError message={error} />
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  narrow: { flex: 1 },
  wide: { flex: 1.4 },
  center: { textAlign: 'center' },
});
