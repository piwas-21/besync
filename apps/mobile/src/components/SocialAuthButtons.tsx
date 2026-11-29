// design: tokens-only
/**
 * "Continue with Apple" / "Continue with Google" buttons.
 *
 * Renders only what is usable: Apple on iOS devices that support it (the official
 * AppleAuthenticationButton, as the App Store guidelines require; BLACK on a light theme, WHITE on
 * a dark one), Google when a client id for this platform is configured. With neither, it renders
 * nothing, so the screen looks exactly as it did before social sign-in existed.
 *
 * The component only obtains the provider token. What happens with it (sign in, or confirm an
 * account deletion) is the caller's `onCredential`; anything thrown there or by the provider step
 * goes to `onError`, and a user cancel is silent.
 */

import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { PressableScale, Text, useTheme } from '../design';
import { t } from '../i18n';
import {
  NONCE_REFRESH_MS,
  prefetchSocialNonce,
  registerSocialNonceSurface,
  SocialCredential,
  signInWithProvider,
} from '../services/socialAuth';
import { useSocialAvailability } from '../hooks/useSocialAvailability';
import type { SocialNoncePurpose } from '../api/auth';
import type { SocialProviderName } from '../services/socialAuthErrors';

interface Props {
  /** 'continue' for sign-in screens, 'confirm' to re-authenticate (account deletion). */
  variant?: 'continue' | 'confirm';
  /** Greys the buttons out (for example while a request is in flight or a form is incomplete). */
  disabled?: boolean;
  /** Reports whether a provider step or the credential handler is in flight. */
  onBusyChange?: (busy: boolean) => void;
  /** What the server nonce is for: sign-in ('login', default) or deletion confirmation ('delete'). */
  purpose?: SocialNoncePurpose;
  onCredential: (credential: SocialCredential) => Promise<void> | void;
  onError: (error: unknown, provider: SocialProviderName) => void;
}

export const SocialAuthButtons: React.FC<Props> = ({
  variant = 'continue',
  disabled = false,
  onBusyChange,
  purpose = 'login',
  onCredential,
  onError,
}) => {
  const { colors, space, radius, scheme } = useTheme();
  const { apple: appleAvailable, google: googleAvailable, any } = useSocialAvailability();
  const [busy, setBusy] = React.useState<SocialProviderName | null>(null);

  // Have a server nonce ready before the click (a popup must open without awaiting the network).
  React.useEffect(() => {
    const unregister = registerSocialNonceSurface(purpose);
    void prefetchSocialNonce(purpose);
    const timer = setInterval(() => void prefetchSocialNonce(purpose), NONCE_REFRESH_MS);
    return () => {
      clearInterval(timer);
      unregister();
    };
  }, [purpose]);

  React.useEffect(() => {
    onBusyChange?.(busy !== null);
  }, [busy, onBusyChange]);

  const run = async (provider: SocialProviderName) => {
    if (busy || disabled) return;
    setBusy(provider);
    try {
      const credential = await signInWithProvider(provider, purpose);
      if (credential) await onCredential(credential);
    } catch (error) {
      onError(error, provider);
    } finally {
      setBusy(null);
    }
  };

  if (!any) return null;

  const inactive = disabled || busy !== null;
  const googleLabel = variant === 'confirm' ? t('auth.social.confirmGoogle') : t('auth.social.continueGoogle');
  const appleStyle =
    scheme === 'dark'
      ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
      : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK;

  return (
    <View style={{ gap: space.sm }}>
      {appleAvailable && (
        <View
          testID="apple-sign-in-wrapper"
          style={inactive ? styles.inactive : undefined}
          pointerEvents={inactive ? 'none' : 'auto'}
          accessibilityState={{ disabled: inactive }}
        >
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={appleStyle}
            cornerRadius={radius.lg}
            style={styles.appleButton}
            onPress={() => void run('apple')}
          />
        </View>
      )}

      {googleAvailable && (
        <PressableScale
          style={[
            styles.googleButton,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
              borderRadius: radius.lg,
              paddingHorizontal: space.lg,
              gap: space.xs,
            },
            inactive && styles.inactive,
          ]}
          onPress={() => void run('google')}
          disabled={inactive}
          accessibilityRole="button"
          accessibilityLabel={googleLabel}
          accessibilityState={{ disabled: inactive }}
        >
          {busy === 'google' ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <>
              <Text variant="headline" accessibilityElementsHidden importantForAccessibility="no">
                G
              </Text>
              <Text variant="headline">{googleLabel}</Text>
            </>
          )}
        </PressableScale>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  appleButton: {
    width: '100%',
    height: 52,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    minHeight: 52,
  },
  inactive: {
    opacity: 0.5,
  },
});
