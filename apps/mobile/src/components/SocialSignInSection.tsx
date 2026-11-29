// design: tokens-only
/**
 * Social sign-in for the Welcome and Login screens: the provider buttons plus the friendly error
 * message. A successful provider step goes through AuthContext.socialLogin, which stores the
 * tokens atomically and sets the session exactly like a password login.
 *
 * Renders nothing (no buttons, no divider, no spacing) when no provider is available.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useSocialAvailability } from '../hooks/useSocialAvailability';
import { Text, useTheme } from '../design';
import { t } from '../i18n';
import { FormError } from '../features/auth/FormError';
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
  const { colors, space } = useTheme();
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
    <View style={{ gap: space.sm }}>
      {withDivider && (
        <View style={[styles.divider, { marginVertical: space.xxs }]}>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
          <Text variant="caption" color="textSecondary" style={{ marginHorizontal: space.md }}>
            {t('auth.or')}
          </Text>
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        </View>
      )}
      {error && <FormError message={error} />}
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
  divider: { flexDirection: 'row', alignItems: 'center' },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
