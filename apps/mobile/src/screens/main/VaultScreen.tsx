/**
 * BeSync VaultScreen
 *
 * The Vault feature - manage encrypted dealbreakers.
 * Dealbreakers are private and used for intelligent matching.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  SafeAreaView,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { vaultApi, Dealbreakers, VaultResponse } from '../../api/vault';
import { COLORS, SPACING, FONT_SIZES } from '../../constants';

// Relationship goal options
const RELATIONSHIP_GOALS = [
  { id: 'CASUAL', label: 'Casual Dating' },
  { id: 'DATING', label: 'Dating' },
  { id: 'SERIOUS', label: 'Serious Relationship' },
  { id: 'MARRIAGE', label: 'Marriage' },
];

// Default dealbreakers
const defaultDealbreakers: Dealbreakers = {
  physical: {
    minAge: 18,
    maxAge: 50,
    minHeight: 150,
    maxHeight: 200,
  },
  lifestyle: {
    acceptSmokers: true,
    acceptDrinkers: true,
    acceptWithChildren: true,
    acceptPetOwners: true,
  },
  values: {
    relationshipGoals: [],
    educationLevels: [],
  },
};

export function VaultScreen() {
  const [vault, setVault] = useState<VaultResponse | null>(null);
  const [dealbreakers, setDealbreakers] = useState<Dealbreakers>(defaultDealbreakers);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // Load vault on mount
  useEffect(() => {
    loadVault();
  }, []);

  const loadVault = async () => {
    try {
      setIsLoading(true);
      const data = await vaultApi.getVault();
      setVault(data);
      if (data) {
        setDealbreakers({
          ...defaultDealbreakers,
          ...data.dealbreakers,
          physical: { ...defaultDealbreakers.physical, ...data.dealbreakers.physical },
          lifestyle: { ...defaultDealbreakers.lifestyle, ...data.dealbreakers.lifestyle },
          values: { ...defaultDealbreakers.values, ...data.dealbreakers.values },
        });
      }
    } catch (error) {
      console.error('Failed to load vault:', error);
      Alert.alert('Error', 'Failed to load your vault preferences.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = useCallback(async () => {
    try {
      setIsSaving(true);
      const updated = await vaultApi.updateVault(dealbreakers);
      setVault(updated);
      setHasChanges(false);
      Alert.alert('Success', 'Your vault has been updated.');
    } catch (error) {
      console.error('Failed to save vault:', error);
      Alert.alert('Error', 'Failed to save your preferences.');
    } finally {
      setIsSaving(false);
    }
  }, [dealbreakers]);

  const handleClear = useCallback(() => {
    Alert.alert(
      'Clear Vault',
      'Are you sure you want to delete all your dealbreaker preferences?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await vaultApi.deleteVault();
              setVault(null);
              setDealbreakers(defaultDealbreakers);
              setHasChanges(false);
              Alert.alert('Success', 'Your vault has been cleared.');
            } catch (error) {
              console.error('Failed to clear vault:', error);
              Alert.alert('Error', 'Failed to clear your vault.');
            }
          },
        },
      ]
    );
  }, []);

  const updatePhysical = (key: keyof NonNullable<Dealbreakers['physical']>, value: number) => {
    setDealbreakers((prev) => ({
      ...prev,
      physical: {
        ...prev.physical,
        [key]: value,
      },
    }));
    setHasChanges(true);
  };

  const updateLifestyle = (key: keyof NonNullable<Dealbreakers['lifestyle']>, value: boolean) => {
    setDealbreakers((prev) => ({
      ...prev,
      lifestyle: {
        ...prev.lifestyle,
        [key]: value,
      },
    }));
    setHasChanges(true);
  };

  const toggleRelationshipGoal = (goalId: string) => {
    setDealbreakers((prev) => {
      const currentGoals = prev.values?.relationshipGoals ?? [];
      const newGoals = currentGoals.includes(goalId)
        ? currentGoals.filter((g) => g !== goalId)
        : [...currentGoals, goalId];
      return {
        ...prev,
        values: {
          ...prev.values,
          relationshipGoals: newGoals,
        },
      };
    });
    setHasChanges(true);
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading your vault...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>🔐 The Vault</Text>
          <Text style={styles.subtitle}>
            Your private dealbreakers. Never shown to matches.
          </Text>
        </View>

        {/* Privacy Notice */}
        <View style={styles.privacyNotice}>
          <Text style={styles.privacyText}>
            🔒 All preferences are encrypted at rest
          </Text>
        </View>

        {/* Physical Preferences Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Age Range</Text>
          
          <View style={styles.sliderContainer}>
            <Text style={styles.sliderLabel}>
              Minimum Age: <Text style={styles.sliderValue}>{dealbreakers.physical?.minAge ?? 18}</Text>
            </Text>
            <Slider
              style={styles.slider}
              minimumValue={18}
              maximumValue={80}
              step={1}
              value={dealbreakers.physical?.minAge ?? 18}
              onValueChange={(v: number) => updatePhysical('minAge', Math.round(v))}
              minimumTrackTintColor={COLORS.primary}
              maximumTrackTintColor={COLORS.border}
              thumbTintColor={COLORS.primary}
            />
          </View>

          <View style={styles.sliderContainer}>
            <Text style={styles.sliderLabel}>
              Maximum Age: <Text style={styles.sliderValue}>{dealbreakers.physical?.maxAge ?? 50}</Text>
            </Text>
            <Slider
              style={styles.slider}
              minimumValue={18}
              maximumValue={80}
              step={1}
              value={dealbreakers.physical?.maxAge ?? 50}
              onValueChange={(v: number) => updatePhysical('maxAge', Math.round(v))}
              minimumTrackTintColor={COLORS.primary}
              maximumTrackTintColor={COLORS.border}
              thumbTintColor={COLORS.primary}
            />
          </View>
        </View>

        {/* Height Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Height Range (cm)</Text>
          
          <View style={styles.sliderContainer}>
            <Text style={styles.sliderLabel}>
              Minimum Height: <Text style={styles.sliderValue}>{dealbreakers.physical?.minHeight ?? 150} cm</Text>
            </Text>
            <Slider
              style={styles.slider}
              minimumValue={120}
              maximumValue={220}
              step={5}
              value={dealbreakers.physical?.minHeight ?? 150}
              onValueChange={(v: number) => updatePhysical('minHeight', Math.round(v))}
              minimumTrackTintColor={COLORS.primary}
              maximumTrackTintColor={COLORS.border}
              thumbTintColor={COLORS.primary}
            />
          </View>

          <View style={styles.sliderContainer}>
            <Text style={styles.sliderLabel}>
              Maximum Height: <Text style={styles.sliderValue}>{dealbreakers.physical?.maxHeight ?? 200} cm</Text>
            </Text>
            <Slider
              style={styles.slider}
              minimumValue={120}
              maximumValue={220}
              step={5}
              value={dealbreakers.physical?.maxHeight ?? 200}
              onValueChange={(v: number) => updatePhysical('maxHeight', Math.round(v))}
              minimumTrackTintColor={COLORS.primary}
              maximumTrackTintColor={COLORS.border}
              thumbTintColor={COLORS.primary}
            />
          </View>
        </View>

        {/* Relationship Goals Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Relationship Goals</Text>
          <Text style={styles.sectionHint}>Select all that you're open to</Text>

          <View style={styles.chipsContainer}>
            {RELATIONSHIP_GOALS.map((goal) => {
              const isSelected = dealbreakers.values?.relationshipGoals?.includes(goal.id);
              return (
                <TouchableOpacity
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  key={goal.id}
                  style={[styles.chip, isSelected && styles.chipSelected]}
                  onPress={() => toggleRelationshipGoal(goal.id)}
                >
                  <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                    {goal.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Lifestyle Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lifestyle Preferences</Text>

          <View style={styles.preference}>
            <View style={styles.preferenceInfo}>
              <Text style={styles.preferenceLabel}>Accept Smokers</Text>
              <Text style={styles.preferenceHint}>Include users who smoke</Text>
            </View>
            <Switch
              accessibilityRole="switch"
              accessibilityLabel="Accept smokers"
              accessibilityState={{ checked: dealbreakers.lifestyle?.acceptSmokers ?? true }}
              value={dealbreakers.lifestyle?.acceptSmokers ?? true}
              onValueChange={(v) => updateLifestyle('acceptSmokers', v)}
              trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
              thumbColor={dealbreakers.lifestyle?.acceptSmokers ? COLORS.primary : '#f4f3f4'}
            />
          </View>

          <View style={styles.preference}>
            <View style={styles.preferenceInfo}>
              <Text style={styles.preferenceLabel}>Accept Drinkers</Text>
              <Text style={styles.preferenceHint}>Include users who drink alcohol</Text>
            </View>
            <Switch
              accessibilityRole="switch"
              accessibilityLabel="Accept drinkers"
              accessibilityState={{ checked: dealbreakers.lifestyle?.acceptDrinkers ?? true }}
              value={dealbreakers.lifestyle?.acceptDrinkers ?? true}
              onValueChange={(v) => updateLifestyle('acceptDrinkers', v)}
              trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
              thumbColor={dealbreakers.lifestyle?.acceptDrinkers ? COLORS.primary : '#f4f3f4'}
            />
          </View>

          <View style={styles.preference}>
            <View style={styles.preferenceInfo}>
              <Text style={styles.preferenceLabel}>Accept Parents</Text>
              <Text style={styles.preferenceHint}>Include users with children</Text>
            </View>
            <Switch
              accessibilityRole="switch"
              accessibilityLabel="Accept people with children"
              accessibilityState={{ checked: dealbreakers.lifestyle?.acceptWithChildren ?? true }}
              value={dealbreakers.lifestyle?.acceptWithChildren ?? true}
              onValueChange={(v) => updateLifestyle('acceptWithChildren', v)}
              trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
              thumbColor={dealbreakers.lifestyle?.acceptWithChildren ? COLORS.primary : '#f4f3f4'}
            />
          </View>

          <View style={styles.preference}>
            <View style={styles.preferenceInfo}>
              <Text style={styles.preferenceLabel}>Accept Pet Owners</Text>
              <Text style={styles.preferenceHint}>Include users with pets</Text>
            </View>
            <Switch
              accessibilityRole="switch"
              accessibilityLabel="Accept pet owners"
              accessibilityState={{ checked: dealbreakers.lifestyle?.acceptPetOwners ?? true }}
              value={dealbreakers.lifestyle?.acceptPetOwners ?? true}
              onValueChange={(v) => updateLifestyle('acceptPetOwners', v)}
              trackColor={{ false: COLORS.border, true: COLORS.primaryLight }}
              thumbColor={dealbreakers.lifestyle?.acceptPetOwners ? COLORS.primary : '#f4f3f4'}
            />
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: !hasChanges || isSaving, busy: isSaving }}
            style={[styles.saveButton, !hasChanges && styles.disabledButton]}
            onPress={handleSave}
            disabled={!hasChanges || isSaving}
          >
            {isSaving ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.saveButtonText}>Save Changes</Text>
            )}
          </TouchableOpacity>

          {vault && (
            <TouchableOpacity accessibilityRole="button" style={styles.clearButton} onPress={handleClear}>
              <Text style={styles.clearButtonText}>Clear All Preferences</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Last Updated */}
        {vault && (
          <Text style={styles.lastUpdated}>
            Last updated: {new Date(vault.updatedAt).toLocaleDateString()}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xl * 2,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: SPACING.md,
    color: COLORS.textSecondary,
    fontSize: FONT_SIZES.md,
  },
  header: {
    marginBottom: SPACING.lg,
  },
  title: {
    fontSize: FONT_SIZES.xxl,
    fontWeight: 'bold',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  subtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },
  privacyNotice: {
    backgroundColor: COLORS.primaryLight + '20',
    padding: SPACING.md,
    borderRadius: 8,
    marginBottom: SPACING.lg,
  },
  privacyText: {
    color: COLORS.primary,
    fontSize: FONT_SIZES.sm,
    textAlign: 'center',
  },
  section: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  sectionHint: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
  },
  sliderContainer: {
    marginBottom: SPACING.md,
  },
  sliderLabel: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  sliderValue: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  slider: {
    width: '100%',
    height: 40,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: 20,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
  },
  chipTextSelected: {
    color: '#fff',
    fontWeight: '500',
  },
  preference: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  preferenceInfo: {
    flex: 1,
    marginRight: SPACING.md,
  },
  preferenceLabel: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  preferenceHint: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  actions: {
    gap: SPACING.md,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.md,
    borderRadius: 8,
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: COLORS.border,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
  },
  clearButton: {
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  clearButtonText: {
    color: COLORS.error,
    fontSize: FONT_SIZES.md,
  },
  lastUpdated: {
    textAlign: 'center',
    marginTop: SPACING.lg,
    color: COLORS.textSecondary,
    fontSize: FONT_SIZES.sm,
  },
});

export default VaultScreen;
