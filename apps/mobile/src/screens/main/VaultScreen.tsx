// design: tokens-only
/**
 * BeSync VaultScreen
 *
 * The Vault: private, encrypted dealbreakers used for matching, never shown to anyone.
 * Keeps its own dark look in both schemes. The first open plays the one-time unlock moment.
 * Save lives in a sticky bar under the scroll content; the content is padded by the bar's measured height.
 */

import React, { useState } from 'react';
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

const relationshipGoals = () =>
  [
    { id: 'CASUAL', label: t('vault.goals.casual') },
    { id: 'DATING', label: t('vault.goals.dating') },
    { id: 'SERIOUS', label: t('vault.goals.serious') },
    { id: 'MARRIAGE', label: t('vault.goals.marriage') },
  ] as const;

const lifestyleItems = () =>
  [
    { key: 'acceptSmokers', label: t('vault.lifestyle.smokers'), hint: t('vault.lifestyle.smokersHint'), a11y: t('vault.lifestyle.smokersA11y') },
    { key: 'acceptDrinkers', label: t('vault.lifestyle.drinkers'), hint: t('vault.lifestyle.drinkersHint'), a11y: t('vault.lifestyle.drinkersA11y') },
    { key: 'acceptWithChildren', label: t('vault.lifestyle.parents'), hint: t('vault.lifestyle.parentsHint'), a11y: t('vault.lifestyle.parentsA11y') },
    { key: 'acceptPetOwners', label: t('vault.lifestyle.petOwners'), hint: t('vault.lifestyle.petOwnersHint'), a11y: t('vault.lifestyle.petOwnersA11y') },
  ] as const;

export function VaultScreen() {
  const { user } = useAuth();
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const unlock = useVaultUnlock(user?.id);
  const v = useVaultDealbreakers();
  const [barHeight, setBarHeight] = useState(0);
  const physical = v.dealbreakers.physical ?? {};
  const lifestyle = v.dealbreakers.lifestyle ?? {};

  if (v.isLoading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: colors.vault }]}>
        <ActivityIndicator size="large" color={colors.seal} accessibilityLabel={t('vault.loadingA11y')} />
        <Text variant="body" color="vaultMuted" style={{ marginTop: space.md }}>
          {t('vault.loading')}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.vault }]}>
      <ScrollView
        contentContainerStyle={{ padding: space.lg, paddingBottom: barHeight + space.lg }}
        testID="vault-screen"
      >
        <VaultUnlock visible={unlock.show} onDone={unlock.dismiss} />

        <View style={{ marginBottom: space.lg }}>
          <Text variant="title1" color="vaultText" accessibilityRole="header">
            {t('vault.title')}
          </Text>
          <Text variant="body" color="vaultMuted" style={{ marginTop: space.xxs }}>
            {t('vault.intro')}
          </Text>
          <View style={[styles.row, { marginTop: space.sm }]}>
            <Icon name="lock" size={16} color="seal" />
            <Text variant="caption" color="seal" style={{ marginLeft: space.xs }}>
              {t('vault.encrypted')}
            </Text>
          </View>
        </View>

        <VaultSection title={t('vault.age.title')}>
          <VaultSliderRow label={t('vault.age.min')} value={physical.minAge ?? 18} min={18} max={80} step={1} onChange={(n) => v.updatePhysical('minAge', n)} />
          <VaultSliderRow label={t('vault.age.max')} value={physical.maxAge ?? 50} min={18} max={80} step={1} onChange={(n) => v.updatePhysical('maxAge', n)} />
        </VaultSection>

        <VaultSection title={t('vault.height.title')}>
          <VaultSliderRow label={t('vault.height.min')} unit={t('vault.height.unit')} value={physical.minHeight ?? 150} min={120} max={220} step={5} onChange={(n) => v.updatePhysical('minHeight', n)} />
          <VaultSliderRow label={t('vault.height.max')} unit={t('vault.height.unit')} value={physical.maxHeight ?? 200} min={120} max={220} step={5} onChange={(n) => v.updatePhysical('maxHeight', n)} />
        </VaultSection>

        <VaultSection title={t('vault.goals.title')} hint={t('vault.goals.hint')}>
          <VaultGoalChips
            goals={relationshipGoals()}
            selected={v.dealbreakers.values?.relationshipGoals ?? []}
            onToggle={v.toggleGoal}
          />
        </VaultSection>

        <VaultSection title={t('vault.lifestyle.title')}>
          {lifestyleItems().map((item) => (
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

        {v.vault ? (
          <View style={{ marginTop: space.xs }}>
            <VaultLink label={t('vault.clear')} onPress={v.clear} />
            <Text variant="caption" color="vaultMuted" style={[styles.centerText, { marginTop: space.sm }]}>
              {t('vault.lastUpdated', { date: formatDate(v.vault.updatedAt) })}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View
        testID="vault-save-bar"
        onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
        style={[
          styles.bar,
          {
            backgroundColor: colors.vault,
            borderTopColor: colors.vaultSurface,
            paddingHorizontal: space.lg,
            paddingTop: space.sm,
            paddingBottom: space.sm + insets.bottom,
          },
        ]}
      >
        <Button label={t('vault.save')} onPress={() => void v.save()} loading={v.isSaving} disabled={!v.hasChanges} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { justifyContent: 'center', alignItems: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center' },
  centerText: { textAlign: 'center' },
});
