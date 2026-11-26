/**
 * Birthday Step — "When's your birthday?"
 * Light, compliant tone. Hard-gates 18+ (legal requirement).
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  TextInput,
} from 'react-native';
import { StepProps } from './types';
import { COLORS, SPACING, FONT_SIZES } from '../../../constants';

export const BirthdayStep: React.FC<StepProps> = ({ data, onNext, onBack }) => {
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [error, setError] = useState('');

  const handleContinue = () => {
    const d = parseInt(day, 10);
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);

    if (!d || !m || !y || d < 1 || d > 31 || m < 1 || m > 12 || y < 1920 || y > 2020) {
      setError('Please enter a valid date');
      return;
    }

    const dob = new Date(y, m - 1, d);
    const today = new Date();
    const age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    const isUnder18 = age < 18 || (age === 18 && (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())));

    if (isUnder18) {
      setError('You must be 18 or older to use BeSync');
      return;
    }

    const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    onNext({ dateOfBirth: dateStr });
  };

  const isValid = day.length > 0 && month.length > 0 && year.length === 4;

  return (
    <View style={styles.container}>
      <View style={styles.questionSection}>
        <Text style={styles.emoji}>🎂</Text>
        <Text style={styles.question}>When's your birthday?</Text>
        <Text style={styles.hint}>
          You must be 18+ to use BeSync.{'\n'}
          Your age will be shown on your profile.
        </Text>
      </View>

      <View style={styles.inputSection}>
        <View style={styles.dateInputRow}>
          <View style={styles.dateField}>
            <Text style={styles.dateLabel}>Day</Text>
            <TextInput
              accessibilityLabel="Day of birth"
              style={[styles.dateInput, error ? styles.inputError : null]}
              placeholder="DD"
              placeholderTextColor={COLORS.textMuted}
              value={day}
              onChangeText={(t) => { setDay(t.replace(/\D/g, '').slice(0, 2)); setError(''); }}
              keyboardType="number-pad"
              maxLength={2}
              autoFocus
            />
          </View>
          <View style={styles.dateField}>
            <Text style={styles.dateLabel}>Month</Text>
            <TextInput
              accessibilityLabel="Month of birth"
              style={[styles.dateInput, error ? styles.inputError : null]}
              placeholder="MM"
              placeholderTextColor={COLORS.textMuted}
              value={month}
              onChangeText={(t) => { setMonth(t.replace(/\D/g, '').slice(0, 2)); setError(''); }}
              keyboardType="number-pad"
              maxLength={2}
            />
          </View>
          <View style={styles.dateFieldWide}>
            <Text style={styles.dateLabel}>Year</Text>
            <TextInput
              accessibilityLabel="Year of birth"
              style={[styles.dateInput, error ? styles.inputError : null]}
              placeholder="YYYY"
              placeholderTextColor={COLORS.textMuted}
              value={year}
              onChangeText={(t) => { setYear(t.replace(/\D/g, '').slice(0, 4)); setError(''); }}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <View style={styles.actionSection}>
        {onBack && (
          <TouchableOpacity accessibilityRole="button" style={styles.backButton} onPress={onBack}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: !isValid }}
          style={[styles.continueButton, !isValid && styles.buttonDisabled]}
          onPress={handleContinue}
          disabled={!isValid}
        >
          <Text style={styles.continueText}>Continue</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.lg,
  },
  questionSection: {
    alignItems: 'center',
  },
  emoji: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  question: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  hint: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.sm,
    lineHeight: 20,
  },
  inputSection: {
    paddingHorizontal: SPACING.sm,
  },
  dateInputRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  dateField: {
    flex: 1,
  },
  dateFieldWide: {
    flex: 1.4,
  },
  dateLabel: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginBottom: SPACING.xs,
    textAlign: 'center',
  },
  dateInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.md,
    fontSize: FONT_SIZES.lg,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
    textAlign: 'center',
  },
  inputError: {
    borderColor: COLORS.error,
  },
  error: {
    color: COLORS.error,
    fontSize: FONT_SIZES.xs,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  actionSection: {
    gap: SPACING.md,
  },
  backButton: {
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  backText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
  continueButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  continueText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
});
