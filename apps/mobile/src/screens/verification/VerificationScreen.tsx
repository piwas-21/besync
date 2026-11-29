// design: tokens-only
/**
 * Verification hub: shows phone / selfie verification state and
 * hosts the phone OTP and selfie challenge flows.
 */

import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { track } from '../../services/analytics';
import { VerificationRow } from '../../features/verification/VerificationRow';
import { PhoneVerification } from './PhoneVerification';
import { SelfieVerification } from './SelfieVerification';

type Mode = 'hub' | 'phone' | 'selfie';

export const VerificationScreen: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { colors, space } = useTheme();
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

  const content = { flex: 1, backgroundColor: colors.bg } as const;
  const padding = { padding: space.lg, gap: space.md } as const;

  if (mode !== 'hub') {
    return (
      <ScrollView style={content} contentContainerStyle={padding} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'flex-start' }}>
          <Button variant="quiet" size="sm" icon="arrow-left" label={t('verification.back')} onPress={() => setMode('hub')} />
        </View>
        <Text variant="title1" accessibilityRole="header">
          {mode === 'phone' ? t('verification.phone.title') : t('verification.selfie.title')}
        </Text>
        {mode === 'phone' ? (
          <PhoneVerification onSubmitted={() => handleSubmitted('phone')} />
        ) : (
          <SelfieVerification onSubmitted={() => handleSubmitted('selfie')} />
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={content} contentContainerStyle={padding}>
      <Text variant="callout" color="textSecondary">
        {t('verification.hub.intro')}
      </Text>
      <VerificationRow
        icon="smartphone"
        label={t('verification.hub.phone.label')}
        hint={t('verification.hub.phone.hint')}
        accessibilityLabel={t('verification.hub.phone.a11y')}
        done={phoneDone}
        pending={submitted.phone}
        onPress={() => setMode('phone')}
      />
      <VerificationRow
        icon="camera"
        label={t('verification.hub.selfie.label')}
        hint={t('verification.hub.selfie.hint')}
        accessibilityLabel={t('verification.hub.selfie.a11y')}
        done={selfieDone}
        pending={submitted.selfie}
        onPress={() => setMode('selfie')}
      />
    </ScrollView>
  );
};
