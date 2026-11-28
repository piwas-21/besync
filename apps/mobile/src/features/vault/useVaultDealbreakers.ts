/**
 * Load, edit (immutably), save and clear the Vault dealbreakers (moved out of VaultScreen,
 * same API calls and dialogs).
 */

import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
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
        if (active) Alert.alert('Error', 'Failed to load your vault preferences.');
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
      Alert.alert('Success', 'Your vault has been updated.');
    } catch {
      Alert.alert('Error', 'Failed to save your preferences.');
    } finally {
      setIsSaving(false);
    }
  }, [dealbreakers]);

  const clear = useCallback(() => {
    Alert.alert('Clear Vault', 'Are you sure you want to delete all your dealbreaker preferences?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await vaultApi.deleteVault();
            setVault(null);
            setDealbreakers(DEFAULT_DEALBREAKERS);
            setHasChanges(false);
            Alert.alert('Success', 'Your vault has been cleared.');
          } catch {
            Alert.alert('Error', 'Failed to clear your vault.');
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
