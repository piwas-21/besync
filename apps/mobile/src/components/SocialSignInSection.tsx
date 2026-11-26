/**
 * Social sign-in for the Welcome and Login screens: the provider buttons plus the friendly error
 * message. A successful provider step goes through AuthContext.socialLogin, which stores the
 * tokens atomically and sets the session exactly like a password login.
 *
 * Renders nothing (no buttons, no divider, no spacing) when no provider is available.
 */

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useSocialAvailability } from '../hooks/useSocialAvailability';
import { COLORS, FONT_SIZES, SPACING } from '../constants';
import type { SocialCredential } from '../services/socialAuth';
import { SocialProviderName, mapSocialLoginError } from '../services/socialAuthErrors';
import { SocialAuthButtons } from './SocialAuthButtons';

interface Props {
  /** Draws an "or" divider above the buttons (Login: below the password form). */
  withDivider?: boolean;
  /** Greys the provider buttons out (for example while a password login is in flight). */
  disabled?: boolean;
  /** Reports whether a social sign-in is in flight, so the screen can block its own form. */
  onBusyChange?: (busy: boolean) => void;
}

export const SocialSignInSection: React.FC<Props> = ({
  withDivider = false,
  disabled = false,
  onBusyChange,
}) => {
  const { socialLogin } = useAuth();
  const { any } = useSocialAvailability();
  const [error, setError] = React.useState<string | null>(null);

  const handleCredential = async (credential: SocialCredential) => {
    setError(null);
    await socialLogin({
      provider: credential.provider,
      idToken: credential.idToken,
      ...(credential.nonce ? { nonce: credential.nonce } : {}),
      ...(credential.displayName ? { displayName: credential.displayName } : {}),
    });
  };

  const handleError = (err: unknown, provider: SocialProviderName) => {
    setError(mapSocialLoginError(err, provider));
  };

  if (!any) return null;

  return (
    <View style={styles.container}>
      {withDivider && (
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>
      )}
      {error && (
        <View style={styles.errorContainer} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
      <SocialAuthButtons
        disabled={disabled}
        onBusyChange={onBusyChange}
        onCredential={handleCredential}
        onError={handleError}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: SPACING.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    marginHorizontal: SPACING.md,
  },
  errorContainer: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.error,
  },
  errorText: {
    color: COLORS.error,
    fontSize: FONT_SIZES.sm,
  },
});
