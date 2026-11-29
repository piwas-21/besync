// design: tokens-only
/**
 * Account deletion dialog (GDPR Art. 17).
 *
 * The server demands proof of recent authentication and decides its kind by the ACCOUNT:
 *  - password accounts: the current password;
 *  - social-only accounts (`user.hasPassword === false`): a fresh Google / Apple ID token, obtained
 *    by signing in with the provider again right now ("Confirm with Apple/Google").
 * If the cached user is out of date, the server's refusal says which proof it wants and the dialog
 * switches (see deletionModeFromError). In both modes the user must also type DELETE.
 */

import React from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { Button, Card, Text, useTheme } from '../design';
import { t } from '../i18n';
import { DeletionProof, gdprApi } from '../api/gdpr';
import { useAuth } from '../contexts/AuthContext';
import { useSocialAvailability } from '../hooks/useSocialAvailability';
import { TextField } from '../features/auth/TextField';
import { deletionDoneText } from '../features/account/deletionDoneText';
import type { SocialCredential } from '../services/socialAuth';
import {
  DeletionMode,
  SocialProviderName,
  deletionModeFromError,
  mapDeletionError,
  resolveDeletionMode,
} from '../services/socialAuthErrors';
import { SocialAuthButtons } from './SocialAuthButtons';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export const DeleteAccountModal: React.FC<Props> = ({ visible, onClose }) => {
  const { colors, space } = useTheme();
  const { user, logout } = useAuth();
  const { any: socialAvailable } = useSocialAvailability();
  const [confirmText, setConfirmText] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);
  const [serverHint, setServerHint] = React.useState<DeletionMode | null>(null);

  const mode = resolveDeletionMode(user?.hasPassword, serverHint);
  const typedDelete = confirmText === 'DELETE';
  const canConfirmWithPassword = typedDelete && password.length > 0 && !deleting;

  const close = () => {
    setConfirmText('');
    setPassword('');
    setServerHint(null);
    onClose();
  };

  const submit = async (proof: DeletionProof, provider?: SocialProviderName) => {
    setDeleting(true);
    try {
      const result = await gdprApi.requestDeletion(proof);
      close();
      // What the server promises (grace period and date), not a number baked into the app
      Alert.alert(
        t('account.delete.doneTitle'),
        deletionDoneText(result.message, result.completionDate),
      );
      await logout();
    } catch (err) {
      // 401 wrong or wrong-kind proof, 403 provider not linked, 429 too many attempts:
      // the server's message says what to do; a wrong-kind refusal also switches the dialog.
      const hint = deletionModeFromError(err);
      if (hint) setServerHint(hint);
      Alert.alert(t('account.delete.failedTitle'), mapDeletionError(err, provider));
    } finally {
      setDeleting(false);
    }
  };

  const confirmWithPassword = () => {
    if (!canConfirmWithPassword) return;
    void submit({ password });
  };

  const confirmWithProvider = async (credential: SocialCredential) => {
    await submit(
      {
        socialProvider: credential.provider,
        idToken: credential.idToken,
        ...(credential.nonce ? { nonce: credential.nonce } : {}),
      },
      credential.provider,
    );
  };

  const reportProviderError = (err: unknown, provider: SocialProviderName) => {
    Alert.alert(t('account.delete.failedTitle'), mapDeletionError(err, provider));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.overlay }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.lg }}
        >
          <Card padding="lg" accessibilityViewIsModal style={{ gap: space.md }}>
            <Text variant="title2" color="danger" accessibilityRole="header">
              {t('account.delete.title')}
            </Text>

            <Text variant="callout" color="textSecondary">
              {t(mode === 'password' ? 'account.delete.bodyPassword' : 'account.delete.bodySocial')}
            </Text>

            {mode === 'password' ? (
              <TextField
                label={t('account.delete.passwordLabel')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                textContentType="password"
                placeholder={t('account.delete.passwordPlaceholder')}
                editable={!deleting}
              />
            ) : null}

            <TextField
              label={t('account.delete.confirmLabel')}
              value={confirmText}
              onChangeText={setConfirmText}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder={t('account.delete.confirmPlaceholder')}
              editable={!deleting}
            />

            {mode === 'password' ? (
              <Text variant="caption" color="textMuted">
                {t('account.delete.hintPassword')}
              </Text>
            ) : socialAvailable ? (
              <SocialAuthButtons
                variant="confirm"
                purpose="delete"
                disabled={!typedDelete || deleting}
                onCredential={confirmWithProvider}
                onError={reportProviderError}
              />
            ) : (
              <Text variant="caption" color="textMuted">
                {t('account.delete.hintNoSocial')}
              </Text>
            )}

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
              <Button
                variant="quiet"
                size="sm"
                label={t('account.delete.cancel')}
                onPress={close}
                disabled={deleting}
              />
              {mode === 'password' ? (
                <Button
                  variant="danger"
                  size="sm"
                  label={deleting ? t('account.delete.deleting') : t('account.delete.action')}
                  onPress={confirmWithPassword}
                  disabled={!canConfirmWithPassword}
                  loading={deleting}
                />
              ) : null}
            </View>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};
