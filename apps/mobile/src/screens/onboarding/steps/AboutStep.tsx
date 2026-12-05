// design: tokens-only
/**
 * About step: "What's your name and birthday?" Name and birthday on one screen. The birthday is a
 * hard 18+ gate (legal requirement); only the age is ever shown, never the date.
 */

import React, { forwardRef, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { StepProps } from './types';
import { FieldError, StepActions, StepLayout, useFieldStyle } from './StepLayout';
import { Text, useTheme } from '../../../design';
import { t, type TranslationKey } from '../../../i18n';
import { parseBirthdate } from '../../../features/onboarding/birthdate';
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '../../../features/onboarding/model';

type TextInputHandle = React.ElementRef<typeof TextInput>;

const digits = (text: string, max: number): string => text.replace(/\D/g, '').slice(0, max);

interface FieldProps {
  label: TranslationKey;
  a11y: TranslationKey;
  placeholder: TranslationKey;
  value: string;
  maxLength: number;
  onChange: (text: string) => void;
  hasError: boolean;
  wide?: boolean;
  /** Moves focus on once the field is full (day -> month -> year), as people type a date in one go. */
  onFilled?: () => void;
}

const DateField = forwardRef<TextInputHandle, FieldProps>(function DateField(
  { label, a11y, placeholder, value, maxLength, onChange, hasError, wide, onFilled },
  ref
) {
  const { colors, space } = useTheme();
  const fieldStyle = useFieldStyle(hasError, 'center');
  return (
    <View style={wide ? styles.wide : styles.narrow}>
      <Text variant="caption" color="textSecondary" style={{ marginBottom: space.xxs }}>
        {t(label)}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={t(a11y)}
        style={fieldStyle}
        placeholder={t(placeholder)}
        placeholderTextColor={colors.textMuted}
        value={value}
        onChangeText={(text) => {
          const next = digits(text, maxLength);
          onChange(next);
          if (next.length === maxLength && next !== value) onFilled?.();
        }}
        keyboardType="number-pad"
        maxLength={maxLength}
      />
    </View>
  );
});

export const AboutStep: React.FC<StepProps> = ({ draft, patch, onNext }) => {
  const { colors, space } = useTheme();
  const [problem, setProblem] = useState<{ field: 'name' | 'birth'; message: string } | null>(null);
  const nameStyle = useFieldStyle(problem?.field === 'name');
  const birthError = problem?.field === 'birth';
  const dayRef = useRef<TextInputHandle>(null);
  const monthRef = useRef<TextInputHandle>(null);
  const yearRef = useRef<TextInputHandle>(null);
  const filled =
    draft.displayName.trim() !== '' &&
    draft.birthDay !== '' &&
    draft.birthMonth !== '' &&
    draft.birthYear.length === 4;

  const edit = (change: Parameters<StepProps['patch']>[0]) => {
    patch(change);
    setProblem(null);
  };

  const handleContinue = () => {
    const name = draft.displayName.trim();
    if (name.length < MIN_NAME_LENGTH)
      return setProblem({ field: 'name', message: t('onboarding.name.tooShort') });
    if (name.length > MAX_NAME_LENGTH)
      return setProblem({ field: 'name', message: t('onboarding.name.tooLong') });
    const birth = parseBirthdate(draft.birthDay, draft.birthMonth, draft.birthYear);
    if (birth.status === 'under18')
      return setProblem({ field: 'birth', message: t('onboarding.birthday.under18') });
    if (birth.status !== 'ok')
      return setProblem({ field: 'birth', message: t('onboarding.birthday.invalid') });
    patch({ displayName: name });
    onNext();
  };

  return (
    <StepLayout
      icon="profile"
      title={t('onboarding.about.title')}
      hint={t('onboarding.about.hint')}
      actions={<StepActions onContinue={handleContinue} continueDisabled={!filled} />}
    >
      <View style={{ gap: space.lg }}>
        <View>
          <Text variant="label" color="textSecondary" style={{ marginBottom: space.xs }}>
            {t('onboarding.name.field')}
          </Text>
          <TextInput
            accessibilityLabel={t('onboarding.name.label')}
            style={nameStyle}
            placeholder={t('onboarding.name.placeholder')}
            placeholderTextColor={colors.textMuted}
            value={draft.displayName}
            onChangeText={(displayName) => edit({ displayName })}
            maxLength={MAX_NAME_LENGTH}
            autoCapitalize="words"
            autoComplete="given-name"
            returnKeyType="next"
            onSubmitEditing={() => dayRef.current?.focus()}
          />
        </View>
        <View>
          <Text variant="label" color="textSecondary" style={{ marginBottom: space.xs }}>
            {t('onboarding.birthday.field')}
          </Text>
          <View style={[styles.row, { gap: space.sm }]}>
            <DateField
              ref={dayRef}
              label="onboarding.birthday.day"
              a11y="onboarding.birthday.dayLabel"
              placeholder="onboarding.birthday.dayPlaceholder"
              value={draft.birthDay}
              maxLength={2}
              onChange={(birthDay) => edit({ birthDay })}
              onFilled={() => monthRef.current?.focus()}
              hasError={birthError}
            />
            <DateField
              ref={monthRef}
              label="onboarding.birthday.month"
              a11y="onboarding.birthday.monthLabel"
              placeholder="onboarding.birthday.monthPlaceholder"
              value={draft.birthMonth}
              maxLength={2}
              onChange={(birthMonth) => edit({ birthMonth })}
              onFilled={() => yearRef.current?.focus()}
              hasError={birthError}
            />
            <DateField
              ref={yearRef}
              label="onboarding.birthday.year"
              a11y="onboarding.birthday.yearLabel"
              placeholder="onboarding.birthday.yearPlaceholder"
              value={draft.birthYear}
              maxLength={4}
              onChange={(birthYear) => edit({ birthYear })}
              hasError={birthError}
              wide
            />
          </View>
        </View>
      </View>
      <FieldError message={problem?.message ?? ''} />
    </StepLayout>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  narrow: { flex: 1 },
  wide: { flex: 1.4 },
});
