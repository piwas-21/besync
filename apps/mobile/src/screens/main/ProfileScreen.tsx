/**
 * BeSync Profile Screen
 * 
 * Displays user profile data from the backend API.
 * Handles three states: loading, no profile (prompt to create), and profile view.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../contexts/AuthContext';
import { profileApi, Profile } from '../../api';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';
import { RootStackParamList } from '../../navigation/types';
import { IntentionBadge } from '../../components/IntentionBadge';
import { VoicePromptBubble } from '../../components/VoicePromptBubble';

type ProfileNavigationProp = NativeStackNavigationProp<RootStackParamList>;

export const ProfileScreen: React.FC = () => {
  const { user, logout } = useAuth();
  const [authLoading, setAuthLoading] = useState(false); // sign-out in flight
  const navigation = useNavigation<ProfileNavigationProp>();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasProfile, setHasProfile] = useState(false);

  // Reload profile every time the screen gains focus
  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [])
  );

  const loadProfile = async () => {
    try {
      setIsLoading(true);
      const data = await profileApi.getMyProfile();
      setProfile(data);
      setHasProfile(true);
    } catch (error: any) {
      // 404 = no profile yet, which is expected for new users
      if (error?.response?.status === 404) {
        setProfile(null);
        setHasProfile(false);
      } else {
        // Other errors — still show the screen but without profile data
        setProfile(null);
        setHasProfile(false);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    if (authLoading) return;
    setAuthLoading(true);
    try {
      await logout();
    } catch {
      Alert.alert('Sign out failed', 'We could not sign you out. Please try again.');
    } finally {
      setAuthLoading(false); // no-op once the screen is gone after a successful sign-out
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  // No profile state — prompt to create
  if (!hasProfile) {
    return (
      <ScrollView style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>✨</Text>
          <Text style={styles.emptyTitle}>Create your profile</Text>
          <Text style={styles.emptySubtitle}>
            Set up your profile to start syncing with others
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.createButton}
            onPress={() => navigation.navigate('EditProfile', { mode: 'create' })}
          >
            <Text style={styles.createButtonText}>Get Started</Text>
          </TouchableOpacity>
        </View>

        {/* Account section always visible */}
        <View style={styles.accountSection}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Email</Text>
              <Text style={styles.infoValue}>{user?.email}</Text>
            </View>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            accessibilityState={{ disabled: authLoading, busy: authLoading }}
            style={styles.logoutButton}
            onPress={handleLogout}
            disabled={authLoading}
          >
            {authLoading ? (
              <ActivityIndicator color={COLORS.error} />
            ) : (
              <Text style={styles.logoutText}>Sign Out</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  // Profile exists — show profile data
  const isSelfieVerified = Boolean(user?.photoVerified || user?.soulIdVerified);
  return (
    <ScrollView style={styles.container}>
      {/* Profile Header */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {profile?.displayName?.[0]?.toUpperCase() ?? 'U'}
          </Text>
        </View>
        <Text style={styles.name}>{profile?.displayName}</Text>
        {profile?.age != null && (
          <Text style={styles.age}>{profile.age} years old</Text>
        )}
        {profile?.gender && (
          <Text style={styles.gender}>{profile.gender}</Text>
        )}
      </View>

      {/* Bio */}
      {profile?.bio ? (
        <View style={styles.bioCard}>
          <Text style={styles.bioText}>{profile.bio}</Text>
        </View>
      ) : null}

      {/* Voice Prompts */}
      {profile?.prompts && profile.prompts.some(p => p.voiceUrl) && (
        <View style={styles.infoCard}>
          <Text style={[styles.infoLabel, { marginBottom: SPACING.sm }]}>🎙️ Voice Prompts</Text>
          {profile.prompts
            .filter(p => p.voiceUrl)
            .map(p => (
              <VoicePromptBubble
                key={p.id}
                voiceUrl={p.voiceUrl!}
                duration={p.voiceDuration ?? 0}
                promptText={p.prompt.text}
              />
            ))}
        </View>
      )}

      {/* Profile Info */}
      <View style={styles.infoCard}>
        {profile?.datingMode && (
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Looking for</Text>
            <IntentionBadge mode={profile.datingMode} size="md" />
          </View>
        )}
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Email Verified</Text>
          <Text
            style={[
              styles.infoValue,
              user?.emailVerified ? styles.verified : styles.notVerified,
            ]}
          >
            {user?.emailVerified ? '✓ Verified' : '✗ Not Verified'}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Phone</Text>
          <Text
            style={[
              styles.infoValue,
              user?.phoneVerified ? styles.verified : styles.notVerified,
            ]}
          >
            {user?.phoneVerified ? '✓ Verified' : '✗ Not Verified'}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Selfie</Text>
          <Text
            style={[styles.infoValue, isSelfieVerified ? styles.verified : styles.notVerified]}
          >
            {isSelfieVerified ? '✓ Verified' : '✗ Not Verified'}
          </Text>
        </View>
      </View>

      {/* Settings Section */}
      <View style={styles.settingsSection}>
        <Text style={styles.sectionTitle}>Settings</Text>

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.settingsItem}
          onPress={() => navigation.navigate('EditProfile', { mode: 'edit' })}
        >
          <Text style={styles.settingsIcon}>✏️</Text>
          <View style={styles.settingsContent}>
            <Text style={styles.settingsLabel}>Edit Profile</Text>
            <Text style={styles.settingsHint}>Update your info</Text>
          </View>
          <Text style={styles.settingsArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.settingsItem, { marginTop: SPACING.sm }]}
          onPress={() => navigation.navigate('EditPrompts')}
        >
          <Text style={styles.settingsIcon}>💬</Text>
          <View style={styles.settingsContent}>
            <Text style={styles.settingsLabel}>My Prompts</Text>
            <Text style={styles.settingsHint}>Show who you really are</Text>
          </View>
          <Text style={styles.settingsArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.settingsItem, { marginTop: SPACING.sm }]}
          onPress={() => navigation.navigate('SyncSignals')}
        >
          <Text style={styles.settingsIcon}>💫</Text>
          <View style={styles.settingsContent}>
            <Text style={styles.settingsLabel}>Sync Signals</Text>
            <Text style={styles.settingsHint}>Notes people sent you</Text>
          </View>
          <Text style={styles.settingsArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.settingsItem, { marginTop: SPACING.sm }]}
          onPress={() => navigation.navigate('Premium')}
        >
          <Text style={styles.settingsIcon}>💎</Text>
          <View style={styles.settingsContent}>
            <Text style={styles.settingsLabel}>BeSync Premium</Text>
            <Text style={styles.settingsHint}>One-time passes, no auto-renewal</Text>
          </View>
          <Text style={styles.settingsArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.settingsItem, { marginTop: SPACING.sm }]}
          onPress={() => navigation.navigate('Verification')}
        >
          <Text style={styles.settingsIcon}>✅</Text>
          <View style={styles.settingsContent}>
            <Text style={styles.settingsLabel}>Verification</Text>
            <Text style={styles.settingsHint}>Verify your phone and selfie</Text>
          </View>
          <Text style={styles.settingsArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.settingsItem, { marginTop: SPACING.sm }]}
          onPress={() => navigation.navigate('Vault')}
        >
          <Text style={styles.settingsIcon}>🔐</Text>
          <View style={styles.settingsContent}>
            <Text style={styles.settingsLabel}>The Vault</Text>
            <Text style={styles.settingsHint}>Manage your dealbreakers</Text>
          </View>
          <Text style={styles.settingsArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.settingsItem, { marginTop: SPACING.sm }]}
          onPress={() => navigation.navigate('Settings')}
        >
          <Text style={styles.settingsIcon}>⚙️</Text>
          <View style={styles.settingsContent}>
            <Text style={styles.settingsLabel}>Settings</Text>
            <Text style={styles.settingsHint}>Notifications, privacy and blocked users</Text>
          </View>
          <Text style={styles.settingsArrow}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Logout Button */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        accessibilityState={{ disabled: authLoading, busy: authLoading }}
        style={styles.logoutButton}
        onPress={handleLogout}
        disabled={authLoading}
      >
        {authLoading ? (
          <ActivityIndicator color={COLORS.error} />
        ) : (
          <Text style={styles.logoutText}>Sign Out</Text>
        )}
      </TouchableOpacity>

      {/* Bottom spacer */}
      <View style={{ height: SPACING.xxl }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.lg,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Empty state (no profile)
  emptyState: {
    alignItems: 'center',
    marginTop: SPACING.xxl * 2,
    marginBottom: SPACING.xl,
  },
  emptyEmoji: {
    fontSize: 64,
    marginBottom: SPACING.lg,
  },
  emptyTitle: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  emptySubtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.xl,
    paddingHorizontal: SPACING.xl,
  },
  createButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl * 2,
  },
  createButtonText: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  accountSection: {
    marginTop: SPACING.xl,
  },
  // Header
  header: {
    alignItems: 'center',
    marginVertical: SPACING.xl,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  avatarText: {
    fontSize: 42,
    fontWeight: 'bold',
    color: COLORS.textPrimary,
  },
  name: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  age: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },
  gender: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  // Bio
  bioCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  bioText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  // Info cards
  infoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  infoLabel: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },
  infoValue: {
    fontSize: FONT_SIZES.md,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  verified: {
    color: COLORS.success,
  },
  notVerified: {
    color: COLORS.warning,
  },
  // Settings
  settingsSection: {
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  settingsItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingsIcon: {
    fontSize: 24,
    marginRight: SPACING.md,
  },
  settingsContent: {
    flex: 1,
  },
  settingsLabel: {
    fontSize: FONT_SIZES.md,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  settingsHint: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  settingsArrow: {
    fontSize: 24,
    color: COLORS.textMuted,
  },
  // Logout
  logoutButton: {
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    padding: SPACING.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.error,
    marginBottom: SPACING.xl,
  },
  logoutText: {
    color: COLORS.error,
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
});

export default ProfileScreen;
