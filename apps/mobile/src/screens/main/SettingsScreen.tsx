/**
 * BeSync Settings Screen
 *
 * R2.8: User settings and account management.
 * Includes: notification preferences, account actions, app info.
 *
 * Quality Gate: All 5 competitors have settings screens.
 * BeSync differentiator: transparency about data usage, GDPR controls.
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Share,
  Linking,
  Modal,
  TextInput,
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { gdprApi } from '../../api/gdpr';
import { useAuth } from '../../contexts/AuthContext';
import { useNotifications } from '../../hooks/useNotifications';
import { useNotificationPreferences } from '../../hooks/useNotificationPreferences';
import { useAnalyticsConsent } from '../../hooks/useAnalyticsConsent';
import type { NotificationPreferences } from '../../api/notifications';

interface SettingRowProps {
  label: string;
  icon: string;
  onPress?: () => void;
  value?: boolean;
  onValueChange?: (val: boolean) => void;
  switchDisabled?: boolean;
  destructive?: boolean;
  subtitle?: string;
}

const SettingRow: React.FC<SettingRowProps> = ({
  label,
  icon,
  onPress,
  value,
  onValueChange,
  switchDisabled,
  destructive,
  subtitle,
}) => (
  <TouchableOpacity
    style={styles.settingRow}
    onPress={onPress}
    disabled={!onPress && !onValueChange}
    accessibilityLabel={label}
  >
    <View style={styles.settingLeft}>
      <Text style={styles.settingIcon}>{icon}</Text>
      <View>
        <Text style={[styles.settingLabel, destructive && styles.destructiveText]}>
          {label}
        </Text>
        {subtitle && <Text style={styles.settingSubtitle}>{subtitle}</Text>}
      </View>
    </View>
    {onValueChange !== undefined && value !== undefined ? (
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={switchDisabled}
        trackColor={{ false: COLORS.border, true: COLORS.primary }}
        thumbColor="#FFFFFF"
      />
    ) : onPress ? (
      <Text style={styles.chevron}>›</Text>
    ) : null}
  </TouchableOpacity>
);

export const SettingsScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const [showDistance, setShowDistance] = React.useState(true);

  // Device permission (master row) and per-type preferences stored on the server.
  const push = useNotifications();
  const { preferences, isLoading: prefsLoading, setPreference } = useNotificationPreferences();

  const changePreference = async (key: keyof NotificationPreferences, value: boolean) => {
    const saved = await setPreference(key, value);
    if (!saved) Alert.alert('Error', 'Could not save your notification setting. Please try again.');
  };

  const handlePushToggle = (next: boolean) => {
    if (next) {
      void push.enable();
      return;
    }
    // Permission can only be withdrawn in the system settings.
    Alert.alert(
      'Turn off notifications',
      'Notifications are controlled by your phone. Open settings to turn them off?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open settings', onPress: () => void Linking.openSettings() },
      ],
    );
  };

  const pushSubtitle = !push.isSupported
    ? 'Not available in this build'
    : push.permission === 'denied'
      ? 'Blocked in your phone settings'
      : undefined;

  const analytics = useAnalyticsConsent();
  const changeAnalytics = async (next: boolean) => {
    const saved = await analytics.setGranted(next);
    if (!saved) {
      Alert.alert(
        'Error',
        next
          ? 'Could not save your choice. Analytics stays off.'
          : 'Analytics is off on this device, but we could not save it. Please try again.',
      );
    }
  };

  const { logout } = useAuth();
  const [exporting, setExporting] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleteText, setDeleteText] = React.useState('');
  const [deletePassword, setDeletePassword] = React.useState('');
  const [deleting, setDeleting] = React.useState(false);

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const data = await gdprApi.getPersonalData();
      const json = JSON.stringify(data, null, 2);
      Alert.alert(
        'Your Data',
        `Your personal data is ready (${json.length} characters of JSON). Share or save it now?`,
        [
          { text: 'Close', style: 'cancel' },
          { text: 'Share / Save', onPress: () => void Share.share({ message: json }) },
        ],
      );
    } catch {
      Alert.alert('Error', 'Could not load your data. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const closeDelete = () => {
    setDeleteOpen(false);
    setDeleteText('');
    setDeletePassword('');
  };

  const canConfirmDelete = deleteText === 'DELETE' && deletePassword.length > 0 && !deleting;

  const handleConfirmDelete = async () => {
    if (!canConfirmDelete) return;
    setDeleting(true);
    try {
      const result = await gdprApi.requestDeletion({ password: deletePassword });
      closeDelete();
      // What the server promises (grace period and date), not a number baked into the app
      const date = new Date(result.completionDate);
      const when = Number.isNaN(date.getTime())
        ? ''
        : `\n\nYour data is permanently deleted on or after ${date.toLocaleDateString()}.`;
      Alert.alert('Account deactivated', `${result.message}${when}`);
      await logout();
    } catch (err) {
      // 401 wrong password, 429 too many attempts: the server's message says what to do
      const message = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      Alert.alert(
        'Could not delete your account',
        typeof message === 'string' && message.length > 0
          ? message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      {/* Notifications Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <SettingRow
          icon="🔔"
          label="Push Notifications"
          subtitle={pushSubtitle}
          value={push.permission === 'granted'}
          onValueChange={handlePushToggle}
          switchDisabled={!push.isSupported}
        />
        <SettingRow
          icon="💜"
          label="New Match Alerts"
          value={preferences?.newMatch ?? true}
          onValueChange={(next) => void changePreference('newMatch', next)}
          switchDisabled={prefsLoading || !preferences}
        />
        <SettingRow
          icon="💬"
          label="Message Alerts"
          subtitle="Never shows what the message says"
          value={preferences?.newMessage ?? true}
          onValueChange={(next) => void changePreference('newMessage', next)}
          switchDisabled={prefsLoading || !preferences}
        />
      </View>

      {/* Discovery Preferences */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Discovery</Text>
        <SettingRow
          icon="📍"
          label="Show Distance"
          subtitle="Display distance on your profile"
          value={showDistance}
          onValueChange={setShowDistance}
        />
        <SettingRow
          icon="🎯"
          label="Dating Preferences"
          subtitle="Age range, gender preferences"
          onPress={() => {
            // TODO: Navigate to preferences screen
          }}
        />
      </View>

      {/* Premium */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Premium</Text>
        <SettingRow
          icon="💎"
          label="BeSync Premium"
          subtitle="One-time passes, no auto-renewal"
          onPress={() => navigation?.navigate('Premium')}
        />
      </View>

      {/* Trust */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Trust</Text>
        <SettingRow
          icon="✅"
          label="Verification"
          subtitle="Verify your phone and selfie"
          onPress={() => navigation?.navigate('Verification')}
        />
      </View>

      {/* Privacy & Safety */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Privacy & Safety</Text>
        <SettingRow
          icon="🔒"
          label="Blocked users"
          onPress={() => navigation?.navigate('BlockedUsers')}
        />
        <SettingRow
          icon="📋"
          label="Privacy Policy"
          onPress={() => {
            navigation?.navigate('Privacy');
          }}
        />
        <SettingRow
          icon="📄"
          label="Terms of Service"
          onPress={() => {
            navigation?.navigate('Terms');
          }}
        />
        {analytics.available && (
          <SettingRow
            icon="📊"
            label="Share anonymous usage stats"
            subtitle="Helps improve BeSync. Off by default."
            value={analytics.granted}
            onValueChange={changeAnalytics}
            switchDisabled={!analytics.loaded || analytics.saving}
          />
        )}
        <SettingRow
          icon="📦"
          label="Export My Data"
          subtitle="GDPR: View and share all your personal data"
          onPress={handleExport}
        />
      </View>

      {/* Account */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <SettingRow
          icon="✉️"
          label="Change Email"
          onPress={() => {
            // TODO: Navigate to change email
          }}
        />
        <SettingRow
          icon="🔑"
          label="Change Password"
          onPress={() => {
            // TODO: Navigate to change password
          }}
        />
        <SettingRow
          icon="🚪"
          label="Sign Out"
          onPress={handleLogout}
        />
        <SettingRow
          icon="⚠️"
          label="Delete Account"
          subtitle="Permanently delete your account and data"
          onPress={() => setDeleteOpen(true)}
          destructive
        />
      </View>

      {/* App Info */}
      <View style={styles.footer}>
        <Text style={styles.appName}>BeSync</Text>
        <Text style={styles.version}>Version 1.0.0 (R2)</Text>
        <Text style={styles.tagline}>Real connections, not dopamine hits.</Text>
      </View>
      <Modal visible={deleteOpen} transparent animationType="fade" onRequestClose={closeDelete}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Account</Text>
            <Text style={styles.modalBody}>
              Your account will be deactivated immediately and your data permanently deleted after a
              short waiting period (you will see the exact date once it is done). Enter your
              password and type DELETE to confirm.
            </Text>
            <TextInput
              style={[styles.modalInput, styles.modalInputSpaced]}
              value={deletePassword}
              onChangeText={setDeletePassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              placeholder="Password"
              placeholderTextColor={COLORS.textMuted}
              editable={!deleting}
            />
            <TextInput
              style={styles.modalInput}
              value={deleteText}
              onChangeText={setDeleteText}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="DELETE"
              placeholderTextColor={COLORS.textMuted}
              editable={!deleting}
            />
            <Text style={styles.modalHint}>
              Signed up with Google or Apple and never set a password? Use "Forgot password" on the
              sign-in screen to set one first, or contact support.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={closeDelete} disabled={deleting}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmDelete}
                disabled={!canConfirmDelete}
              >
                <Text
                  style={[
                    styles.modalDelete,
                    !canConfirmDelete && styles.modalDisabled,
                  ]}
                >
                  {deleting ? 'Deleting...' : 'Delete'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: { paddingTop: SPACING.md },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: { fontSize: FONT_SIZES.lg, fontWeight: '700', color: '#FF5252' },
  modalBody: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginVertical: SPACING.md,
    lineHeight: 20,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: SPACING.md,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZES.md,
  },
  modalInputSpaced: { marginBottom: SPACING.sm },
  modalHint: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginTop: SPACING.md,
    lineHeight: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xl,
    marginTop: SPACING.lg,
  },
  modalCancel: { color: COLORS.textSecondary, fontSize: FONT_SIZES.md },
  modalDelete: { color: '#FF5252', fontSize: FONT_SIZES.md, fontWeight: '700' },
  modalDisabled: { opacity: 0.4 },
  section: {
    marginBottom: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    marginHorizontal: SPACING.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: {
    fontSize: FONT_SIZES.xs,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  settingIcon: {
    fontSize: 20,
    width: 28,
    textAlign: 'center',
  },
  settingLabel: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  settingSubtitle: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  destructiveText: {
    color: '#FF5252',
  },
  chevron: {
    fontSize: 24,
    color: COLORS.textMuted,
    fontWeight: '300',
  },
  footer: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    paddingBottom: SPACING.xl + 40,
  },
  appName: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '700',
    color: COLORS.primary,
  },
  version: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  tagline: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    marginTop: 4,
  },
});

export default SettingsScreen;
