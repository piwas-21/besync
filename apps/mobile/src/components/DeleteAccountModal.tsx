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
import {
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS, FONT_SIZES, SPACING } from '../constants';
import { DeletionProof, gdprApi } from '../api/gdpr';
import { useAuth } from '../contexts/AuthContext';
import { clearPendingActivationMarker } from '../contexts/SubscriptionContext';
import { useSocialAvailability } from '../hooks/useSocialAvailability';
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
      if (user?.id) await clearPendingActivationMarker(user.id);
      close();
      // What the server promises (grace period and date), not a number baked into the app
      const date = new Date(result.completionDate);
      const when = Number.isNaN(date.getTime())
        ? ''
        : `\n\nYour data is permanently deleted on or after ${date.toLocaleDateString()}.`;
      Alert.alert('Account deactivated', `${result.message}${when}`);
      await logout();
    } catch (err) {
      // 401 wrong or wrong-kind proof, 403 provider not linked, 429 too many attempts:
      // the server's message says what to do; a wrong-kind refusal also switches the dialog.
      const hint = deletionModeFromError(err);
      if (hint) setServerHint(hint);
      Alert.alert('Could not delete your account', mapDeletionError(err, provider));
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
      { socialProvider: credential.provider, idToken: credential.idToken },
      credential.provider,
    );
  };

  const reportProviderError = (err: unknown, provider: SocialProviderName) => {
    Alert.alert('Could not delete your account', mapDeletionError(err, provider));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Delete Account</Text>

          {mode === 'password' ? (
            <>
              <Text style={styles.body}>
                Your account will be deactivated immediately and your data permanently deleted after
                a short waiting period (you will see the exact date once it is done). Enter your
                password and type DELETE to confirm.
              </Text>
              <TextInput
                accessibilityLabel="Password"
                style={[styles.input, styles.inputSpaced]}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                textContentType="password"
                placeholder="Password"
                placeholderTextColor={COLORS.textMuted}
                editable={!deleting}
              />
            </>
          ) : (
            <Text style={styles.body}>
              Your account will be deactivated immediately and your data permanently deleted after a
              short waiting period (you will see the exact date once it is done). Your account signs
              in with Google or Apple, so type DELETE and then confirm with the same provider.
            </Text>
          )}

          <TextInput
            accessibilityLabel="Type DELETE to confirm"
            style={styles.input}
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="DELETE"
            placeholderTextColor={COLORS.textMuted}
            editable={!deleting}
          />

          {mode === 'password' ? (
            <Text style={styles.hint}>
              Signed up with Google or Apple and never set a password? Use "Forgot password" on the
              sign-in screen to set one first, or contact support.
            </Text>
          ) : socialAvailable ? (
            <View style={styles.social}>
              <SocialAuthButtons
                variant="confirm"
                disabled={!typedDelete || deleting}
                onCredential={confirmWithProvider}
                onError={reportProviderError}
              />
            </View>
          ) : (
            <Text style={styles.hint}>
              Confirming with Google or Apple is not available in this build. Use "Forgot password"
              on the sign-in screen to set a password first, or contact support.
            </Text>
          )}

          <View style={styles.actions}>
            <TouchableOpacity accessibilityRole="button" onPress={close} disabled={deleting}>
              <Text style={styles.cancel}>Cancel</Text>
            </TouchableOpacity>
            {mode === 'password' && (
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !canConfirmWithPassword }} onPress={confirmWithPassword} disabled={!canConfirmWithPassword}>
                <Text style={[styles.delete, !canConfirmWithPassword && styles.disabled]}>
                  {deleting ? 'Deleting...' : 'Delete'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: { fontSize: FONT_SIZES.lg, fontWeight: '700', color: '#FF5252' },
  body: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginVertical: SPACING.md,
    lineHeight: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: SPACING.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
  },
  inputSpaced: { marginBottom: SPACING.sm },
  hint: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginTop: SPACING.md,
    lineHeight: 16,
  },
  social: { marginTop: SPACING.md },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xl,
    marginTop: SPACING.lg,
  },
  cancel: { color: COLORS.textSecondary, fontSize: FONT_SIZES.md },
  delete: { color: '#FF5252', fontSize: FONT_SIZES.md, fontWeight: '700' },
  disabled: { opacity: 0.4 },
});

export default DeleteAccountModal;
