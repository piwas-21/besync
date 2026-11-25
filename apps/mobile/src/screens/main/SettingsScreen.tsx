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
} from 'react-native';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { authApi } from '../../api/auth';

interface SettingRowProps {
  label: string;
  icon: string;
  onPress?: () => void;
  value?: boolean;
  onValueChange?: (val: boolean) => void;
  destructive?: boolean;
  subtitle?: string;
}

const SettingRow: React.FC<SettingRowProps> = ({
  label,
  icon,
  onPress,
  value,
  onValueChange,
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
        trackColor={{ false: COLORS.border, true: COLORS.primary }}
        thumbColor="#FFFFFF"
      />
    ) : onPress ? (
      <Text style={styles.chevron}>›</Text>
    ) : null}
  </TouchableOpacity>
);

export const SettingsScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const [pushEnabled, setPushEnabled] = React.useState(true);
  const [matchNotifs, setMatchNotifs] = React.useState(true);
  const [messageNotifs, setMessageNotifs] = React.useState(true);
  const [showDistance, setShowDistance] = React.useState(true);

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await authApi.logout();
            // Navigation will auto-redirect to auth stack via auth state listener
          },
        },
      ],
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This action is permanent. All your data will be deleted and cannot be recovered. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Final Confirmation',
              'Type DELETE to confirm account deletion.',
              [{ text: 'Cancel', style: 'cancel' }],
            );
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      {/* Notifications Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <SettingRow
          icon="🔔"
          label="Push Notifications"
          value={pushEnabled}
          onValueChange={setPushEnabled}
        />
        <SettingRow
          icon="💜"
          label="New Match Alerts"
          value={matchNotifs}
          onValueChange={setMatchNotifs}
        />
        <SettingRow
          icon="💬"
          label="Message Alerts"
          value={messageNotifs}
          onValueChange={setMessageNotifs}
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
          label="Blocked Users"
          onPress={() => {
            // TODO: Navigate to blocked users list
          }}
        />
        <SettingRow
          icon="📋"
          label="Privacy Policy"
          onPress={() => {
            // TODO: Open privacy policy
          }}
        />
        <SettingRow
          icon="📄"
          label="Terms of Service"
          onPress={() => {
            // TODO: Open terms
          }}
        />
        <SettingRow
          icon="📦"
          label="Export My Data"
          subtitle="GDPR: Download all your personal data"
          onPress={() => {
            Alert.alert(
              'Data Export',
              'We\'ll prepare a copy of your data and email it to you within 48 hours.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Request Export', style: 'default' },
              ],
            );
          }}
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
          onPress={handleDeleteAccount}
          destructive
        />
      </View>

      {/* App Info */}
      <View style={styles.footer}>
        <Text style={styles.appName}>BeSync</Text>
        <Text style={styles.version}>Version 1.0.0 (R2)</Text>
        <Text style={styles.tagline}>Real connections, not dopamine hits.</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl + 20,
    paddingBottom: SPACING.md,
  },
  headerTitle: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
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
