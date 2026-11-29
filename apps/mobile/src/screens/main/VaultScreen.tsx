// design: tokens-only
/**
 * BeSync VaultScreen
 *
 * The Vault: private, encrypted dealbreakers used for matching, never shown to anyone.
 * Keeps its own dark look in both schemes. The first open plays the one-time unlock moment.
 */

import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Icon, Text, useTheme } from '../../design';
import { formatDate, t } from '../../i18n';
import { useVaultDealbreakers } from '../../features/vault/useVaultDealbreakers';
import { useVaultUnlock } from '../../features/vault/useVaultUnlock';
import { VaultUnlock } from '../../features/vault/VaultUnlock';
import {
  VaultGoalChips,
  VaultLink,
  VaultSection,
  VaultSliderRow,
  VaultSwitchRow,
} from '../../features/vault/VaultSections';

const RELATIONSHIP_GOALS = [
  { id: 'CASUAL', label: 'Casual Dating' },
  { id: 'DATING', label: 'Dating' },
  { id: 'SERIOUS', label: 'Serious Relationship' },
  { id: 'MARRIAGE', label: 'Marriage' },
] as const;

const LIFESTYLE = [
  { key: 'acceptSmokers', label: 'Accept Smokers', hint: 'Include users who smoke', a11y: 'Accept smokers' },
  { key: 'acceptDrinkers', label: 'Accept Drinkers', hint: 'Include users who drink alcohol', a11y: 'Accept drinkers' },
  { key: 'acceptWithChildren', label: 'Accept Parents', hint: 'Include users with children', a11y: 'Accept people with children' },
  { key: 'acceptPetOwners', label: 'Accept Pet Owners', hint: 'Include users with pets', a11y: 'Accept pet owners' },
] as const;

export function VaultScreen() {
  const { user } = useAuth();
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const unlock = useVaultUnlock(user?.id);
  const v = useVaultDealbreakers();
  const physical = v.dealbreakers.physical ?? {};
  const lifestyle = v.dealbreakers.lifestyle ?? {};

  if (v.isLoading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.vault }]}>
        <ActivityIndicator size="large" color={colors.seal} accessibilityLabel="Loading your vault" />
        <Text variant="body" color="vaultMuted" style={{ marginTop: space.md }}>
          Loading your vault...
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.vault }]}>
      <ScrollView
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.x4 + insets.bottom }}
        testID="vault-screen"
      >
        <VaultUnlock visible={unlock.show} onDone={unlock.dismiss} />

        <View style={{ marginBottom: space.lg }}>
          <Text variant="title1" color="vaultText" accessibilityRole="header">
            The Vault
          </Text>
          <Text variant="body" color="vaultMuted" style={{ marginTop: space.xxs }}>
            Your private dealbreakers. Never shown to matches.
          </Text>
          <View style={[styles.row, { marginTop: space.sm }]}>
            <Icon name="lock" size={16} color="seal" />
            <Text variant="caption" color="seal" style={{ marginLeft: space.xs }}>
              All preferences are encrypted at rest
            </Text>
          </View>
        </View>

        <VaultSection title="Age Range">
          <VaultSliderRow label="Minimum Age" value={physical.minAge ?? 18} min={18} max={80} step={1} onChange={(n) => v.updatePhysical('minAge', n)} />
          <VaultSliderRow label="Maximum Age" value={physical.maxAge ?? 50} min={18} max={80} step={1} onChange={(n) => v.updatePhysical('maxAge', n)} />
        </VaultSection>

        <VaultSection title="Height Range (cm)">
          <VaultSliderRow label="Minimum Height" unit=" cm" value={physical.minHeight ?? 150} min={120} max={220} step={5} onChange={(n) => v.updatePhysical('minHeight', n)} />
          <VaultSliderRow label="Maximum Height" unit=" cm" value={physical.maxHeight ?? 200} min={120} max={220} step={5} onChange={(n) => v.updatePhysical('maxHeight', n)} />
        </VaultSection>

        <VaultSection title="Relationship Goals" hint="Select all that you're open to">
          <VaultGoalChips
            goals={RELATIONSHIP_GOALS}
            selected={v.dealbreakers.values?.relationshipGoals ?? []}
            onToggle={v.toggleGoal}
          />
        </VaultSection>

        <VaultSection title="Lifestyle Preferences">
          {LIFESTYLE.map((item) => (
            <VaultSwitchRow
              key={item.key}
              label={item.label}
              hint={item.hint}
              a11yLabel={item.a11y}
              value={lifestyle[item.key] ?? true}
              onChange={(value) => v.updateLifestyle(item.key, value)}
            />
          ))}
        </VaultSection>

        <Button
          label="Save Changes"
          onPress={() => void v.save()}
          loading={v.isSaving}
          disabled={!v.hasChanges}
        />
        {v.vault ? (
          <View style={{ marginTop: space.sm }}>
            <VaultLink label="Clear All Preferences" onPress={v.clear} />
            <Text variant="caption" color="vaultMuted" style={[styles.centerText, { marginTop: space.sm }]}>
              {t('vault.lastUpdated', { date: formatDate(v.vault.updatedAt) })}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  centerText: { textAlign: 'center' },
});
