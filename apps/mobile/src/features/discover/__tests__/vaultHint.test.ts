import { loadVaultHint } from '../filters/vaultHint';

const mockGetVault = jest.fn();
jest.mock('../../../api/vault', () => ({ vaultApi: { getVault: (...a: unknown[]) => mockGetVault(...a) } }));

describe('loadVaultHint', () => {
  beforeEach(() => mockGetVault.mockReset());

  it('reads relationship goals and the smoker dealbreaker', async () => {
    mockGetVault.mockResolvedValue({
      dealbreakers: { values: { relationshipGoals: ['SERIOUS'] }, lifestyle: { acceptSmokers: false } },
    });
    expect(await loadVaultHint()).toEqual({ intentions: true, smoking: true });
  });

  it('says nothing is underneath without a Vault or with empty values', async () => {
    mockGetVault.mockResolvedValue(null);
    expect(await loadVaultHint()).toEqual({ intentions: false, smoking: false });
    mockGetVault.mockResolvedValue({
      dealbreakers: { values: { relationshipGoals: [] }, lifestyle: { acceptSmokers: true } },
    });
    expect(await loadVaultHint()).toEqual({ intentions: false, smoking: false });
  });

  it('is null (unknown) when the call fails', async () => {
    mockGetVault.mockRejectedValue(new Error('offline'));
    expect(await loadVaultHint()).toBeNull();
  });
});
