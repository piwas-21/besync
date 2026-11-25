/**
 * Verification hub: shows phone / selfie verification state and
 * hosts the phone OTP and selfie challenge flows.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { type VerificationFlags } from '../../api/verification';
import { PhoneVerification } from './PhoneVerification';
import { SelfieVerification } from './SelfieVerification';

type Mode = 'hub' | 'phone' | 'selfie';

export const VerificationScreen: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const flags = (user ?? {}) as VerificationFlags;
  const [mode, setMode] = useState<Mode>('hub');
  const [justVerified, setJustVerified] = useState<{ phone: boolean; selfie: boolean }>({
    phone: false,
    selfie: false,
  });

  const phoneDone = Boolean(flags.phoneVerified) || justVerified.phone;
  const selfieDone =
    Boolean(flags.photoVerified) || Boolean(flags.soulIdVerified) || justVerified.selfie;

  const handleVerified = (kind: 'phone' | 'selfie') => {
    setJustVerified((prev) => ({ ...prev, [kind]: true }));
    setMode('hub');
    void refreshUser().catch(() => undefined);
  };

  if (mode !== 'hub') {
    return (
      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => setMode('hub')} style={styles.backLink}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{mode === 'phone' ? 'Verify your phone' : 'Verify your selfie'}</Text>
        {mode === 'phone' ? (
          <PhoneVerification onVerified={() => handleVerified('phone')} />
        ) : (
          <SelfieVerification onVerified={() => handleVerified('selfie')} />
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
        hint="Confirm your number with a one-time code"
        onPress={() => setMode('phone')}
      />
      <VerificationRow
        icon="🔮"
        label="Selfie"
        done={selfieDone}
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
  onPress: () => void;
}

const VerificationRow: React.FC<RowProps> = ({ icon, label, hint, done, onPress }) => (
  <TouchableOpacity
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
      {done ? '✓ Verified' : 'Verify ›'}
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
  },
  statusDone: {
    color: COLORS.success,
  },
  statusTodo: {
    color: COLORS.primaryLight,
  },
});

export default VerificationScreen;
