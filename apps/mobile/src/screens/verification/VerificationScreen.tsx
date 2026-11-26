/**
 * Verification hub: shows phone / selfie verification state and
 * hosts the phone OTP and selfie challenge flows.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { track } from '../../services/analytics';
import { PhoneVerification } from './PhoneVerification';
import { SelfieVerification } from './SelfieVerification';

type Mode = 'hub' | 'phone' | 'selfie';

export const VerificationScreen: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [mode, setMode] = useState<Mode>('hub');
  // Submission only means "sent to the server"; "Verified" comes solely from server flags.
  const [submitted, setSubmitted] = useState<{ phone: boolean; selfie: boolean }>({
    phone: false,
    selfie: false,
  });

  const phoneDone = Boolean(user?.phoneVerified);
  const selfieDone = Boolean(user?.photoVerified || user?.soulIdVerified);

  const handleSubmitted = (kind: 'phone' | 'selfie') => {
    track('verification_submitted', { method: kind });
    setSubmitted((prev) => ({ ...prev, [kind]: true }));
    setMode('hub');
    void refreshUser().catch(() => undefined);
  };

  if (mode !== 'hub') {
    return (
      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
        <TouchableOpacity accessibilityRole="button" onPress={() => setMode('hub')} style={styles.backLink}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{mode === 'phone' ? 'Verify your phone' : 'Verify your selfie'}</Text>
        {mode === 'phone' ? (
          <PhoneVerification onSubmitted={() => handleSubmitted('phone')} />
        ) : (
          <SelfieVerification onSubmitted={() => handleSubmitted('selfie')} />
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.intro}>
        Verified profiles build trust. Complete both checks to show your badges.
      </Text>
      <VerificationRow
        icon="📱"
        label="Phone"
        done={phoneDone}
        pending={submitted.phone}
        hint="Confirm your number with a one-time code"
        onPress={() => setMode('phone')}
      />
      <VerificationRow
        icon="🔮"
        label="Selfie"
        done={selfieDone}
        pending={submitted.selfie}
        hint="Match a live selfie to your profile photo"
        onPress={() => setMode('selfie')}
      />
    </ScrollView>
  );
};

interface RowProps {
  icon: string;
  label: string;
  hint: string;
  done: boolean;
  pending: boolean;
  onPress: () => void;
}

const VerificationRow: React.FC<RowProps> = ({ icon, label, hint, done, pending, onPress }) => (
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityState={{ disabled: done }}
    style={styles.row}
    onPress={onPress}
    disabled={done}
    accessibilityLabel={`${label} verification`}
  >
    <Text style={styles.rowIcon}>{icon}</Text>
    <View style={styles.rowContent}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowHint}>{hint}</Text>
    </View>
    <Text style={[styles.status, done ? styles.statusDone : styles.statusTodo]}>
      {done ? '✓ Verified' : pending ? 'Submitted — pending confirmation ›' : 'Verify ›'}
    </Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.lg,
  },
  intro: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZES.sm,
    lineHeight: 20,
    marginBottom: SPACING.lg,
  },
  backLink: {
    marginBottom: SPACING.md,
  },
  backText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
  title: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  rowIcon: {
    fontSize: 24,
    marginRight: SPACING.md,
  },
  rowContent: {
    flex: 1,
  },
  rowLabel: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
  rowHint: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.xs,
    marginTop: 2,
  },
  status: {
    fontSize: FONT_SIZES.sm,
    fontWeight: '600',
    maxWidth: 120,
    textAlign: 'right',
  },
  statusDone: {
    color: COLORS.success,
  },
  statusTodo: {
    color: COLORS.primaryLight,
  },
});

export default VerificationScreen;
