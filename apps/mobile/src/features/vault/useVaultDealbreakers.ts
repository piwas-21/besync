/**
 * Load, edit (immutably), save and clear the Vault dealbreakers (moved out of VaultScreen,
 * same API calls and dialogs).
 */

import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { t } from '../../i18n';
import { vaultApi, type Dealbreakers, type VaultResponse } from '../../api/vault';

export const DEFAULT_DEALBREAKERS: Dealbreakers = {
  physical: { minAge: 18, maxAge: 50, minHeight: 150, maxHeight: 200 },
  lifestyle: {
    acceptSmokers: true,
    acceptDrinkers: true,
    acceptWithChildren: true,
    acceptPetOwners: true,
  },
  values: { relationshipGoals: [], educationLevels: [] },
};

export type PhysicalKey = keyof NonNullable<Dealbreakers['physical']>;
export type LifestyleKey = keyof NonNullable<Dealbreakers['lifestyle']>;

const withDefaults = (stored: Dealbreakers): Dealbreakers => ({
  ...DEFAULT_DEALBREAKERS,
  ...stored,
  physical: { ...DEFAULT_DEALBREAKERS.physical, ...stored.physical },
  lifestyle: { ...DEFAULT_DEALBREAKERS.lifestyle, ...stored.lifestyle },
  values: { ...DEFAULT_DEALBREAKERS.values, ...stored.values },
});

export function useVaultDealbreakers() {
  const [vault, setVault] = useState<VaultResponse | null>(null);
  const [dealbreakers, setDealbreakers] = useState<Dealbreakers>(DEFAULT_DEALBREAKERS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    let active = true;
    vaultApi
      .getVault()
      .then((data) => {
        if (!active) return;
        setVault(data);
        if (data) setDealbreakers(withDefaults(data.dealbreakers));
      })
      .catch(() => {
        if (active) Alert.alert(t('common.error'), t('vault.alert.loadFailed'));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback(async () => {
    try {
      setIsSaving(true);
      const updated = await vaultApi.updateVault(dealbreakers);
      setVault(updated);
      setHasChanges(false);
      Alert.alert(t('common.success'), t('vault.alert.saved'));
    } catch {
      Alert.alert(t('common.error'), t('vault.alert.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  }, [dealbreakers]);

  const clear = useCallback(() => {
    Alert.alert(t('vault.alert.clearTitle'), t('vault.alert.clearBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await vaultApi.deleteVault();
            setVault(null);
            setDealbreakers(DEFAULT_DEALBREAKERS);
            setHasChanges(false);
            Alert.alert(t('common.success'), t('vault.alert.cleared'));
          } catch {
            Alert.alert(t('common.error'), t('vault.alert.clearFailed'));
          }
        },
      },
    ]);
  }, []);

  const updatePhysical = useCallback((key: PhysicalKey, value: number) => {
    setDealbreakers((prev) => ({ ...prev, physical: { ...prev.physical, [key]: value } }));
    setHasChanges(true);
  }, []);

  const updateLifestyle = useCallback((key: LifestyleKey, value: boolean) => {
    setDealbreakers((prev) => ({ ...prev, lifestyle: { ...prev.lifestyle, [key]: value } }));
    setHasChanges(true);
  }, []);

  const toggleGoal = useCallback((goalId: string) => {
    setDealbreakers((prev) => {
      const current = prev.values?.relationshipGoals ?? [];
      const next = current.includes(goalId) ? current.filter((g) => g !== goalId) : [...current, goalId];
      return { ...prev, values: { ...prev.values, relationshipGoals: next } };
    });
    setHasChanges(true);
  }, []);

  return {
    vault,
    dealbreakers,
    isLoading,
    isSaving,
    hasChanges,
    save,
    clear,
    updatePhysical,
    updateLifestyle,
    toggleGoal,
  };
}
