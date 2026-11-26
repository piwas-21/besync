/**
 * Name Step — "What should people call you?"
 * Warm, personal tone. First question = low commitment (foot-in-the-door).
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { StepProps } from './types';
import { COLORS, SPACING, FONT_SIZES } from '../../../constants';

export const NameStep: React.FC<StepProps> = ({ data, onNext }) => {
  const [name, setName] = useState(data.displayName);
  const [error, setError] = useState('');

  const handleContinue = () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters');
      return;
    }
    if (trimmed.length > 30) {
      setError('Name must be 30 characters or less');
      return;
    }
    onNext({ displayName: trimmed });
  };

  return (
    <View style={styles.container}>
      <View style={styles.questionSection}>
        <Text style={styles.emoji}>👋</Text>
        <Text style={styles.question}>What should people call you?</Text>
        <Text style={styles.hint}>
          This is how you'll appear on BeSync. You can change it later.
        </Text>
      </View>

      <View style={styles.inputSection}>
        <TextInput
          accessibilityLabel="Display name"
          style={[styles.input, error ? styles.inputError : null]}
          placeholder="Your display name"
          placeholderTextColor={COLORS.textMuted}
          value={name}
          onChangeText={(text) => { setName(text); setError(''); }}
          autoFocus
          maxLength={30}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={handleContinue}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <View style={styles.actionSection}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: !name.trim() }}
          style={[styles.continueButton, !name.trim() && styles.buttonDisabled]}
          onPress={handleContinue}
          disabled={!name.trim()}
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
  input: {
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
    marginTop: SPACING.xs,
  },
  actionSection: {
    gap: SPACING.md,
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
