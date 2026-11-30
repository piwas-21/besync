import { vaultApi } from '../../../api/vault';

/** Whether the Vault would filter the deck by itself on these lists (the server falls back to it). */
export interface VaultHint {
  intentions: boolean;
  smoking: boolean;
}

/**
 * Reads the Vault dealbreakers that feed the discovery filters (intentions: relationship goals,
 * smoking: not accepting smokers). No Vault means nothing underneath. Null when unknown (the call
 * failed): callers then keep the safe choice and send ANY.
 */
export async function loadVaultHint(): Promise<VaultHint | null> {
  try {
    const vault = await vaultApi.getVault();
    return {
      intentions: (vault?.dealbreakers?.values?.relationshipGoals?.length ?? 0) > 0,
      smoking: vault?.dealbreakers?.lifestyle?.acceptSmokers === false,
    };
  } catch {
    return null;
  }
}
