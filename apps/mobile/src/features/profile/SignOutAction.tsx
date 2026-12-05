import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, useTheme, useToast } from '../../design';
import { useAuth } from '../../contexts/AuthContext';
import { t } from '../../i18n';
import { confirmSignOut } from '../settings/confirmSignOut';

/** Sign out after the same confirm as Settings: quiet text at the very bottom. A failure is a toast. */
export function SignOutAction() {
  const { logout } = useAuth();
  const { space } = useTheme();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await logout();
    } catch {
      toast.show({ message: t('profile.signOutFailed'), tone: 'error' });
    } finally {
      setBusy(false); // no-op once the screen is gone after a successful sign-out
    }
  };

  return (
    <View style={{ alignItems: 'center', marginTop: space.lg }}>
      <Button
        label={t('profile.signOut')}
        accessibilityLabel={t('profile.signOutLabel')}
        variant="quiet"
        loading={busy}
        onPress={() => confirmSignOut(signOut)}
      />
    </View>
  );
}
