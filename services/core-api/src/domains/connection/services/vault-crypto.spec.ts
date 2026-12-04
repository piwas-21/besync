import { Logger } from '@nestjs/common';
import {
  VaultCryptoError,
  decryptEnvelope,
  derivePreviousKey,
  encryptEnvelope,
  scryptKey,
  type VaultKeyring,
} from './vault-crypto';

const keyA = scryptKey('TEST', 'a'.repeat(32), 'salt');
const keyB = scryptKey('TEST', 'b'.repeat(32), 'salt');
const ring = (over: Partial<VaultKeyring> = {}): VaultKeyring => ({
  currentKey: keyA,
  previousKey: null,
  allowLegacy: true,
  ...over,
});
const data = { physical: { minAge: 25 } };

describe('vault-crypto', () => {
  it('round-trips a v1 envelope without needing an upgrade', () => {
    const sealed = encryptEnvelope(keyA, 'user-1', data);
    expect(sealed.startsWith('v1:')).toBe(true);
    expect(decryptEnvelope(ring(), 'user-1', sealed)).toEqual({ data, needsUpgrade: false });
  });

  it('binds the ciphertext to its owner', () => {
    const sealed = encryptEnvelope(keyA, 'user-1', data);
    expect(() => decryptEnvelope(ring(), 'user-2', sealed)).toThrow(VaultCryptoError);
  });

  it('flags rows sealed with the previous key for upgrade', () => {
    const sealed = encryptEnvelope(keyB, 'user-1', data);
    const result = decryptEnvelope(ring({ previousKey: keyB }), 'user-1', sealed);
    expect(result.needsUpgrade).toBe(true);
  });

  it('rejects malformed envelopes with a reason code', () => {
    expect(() => decryptEnvelope(ring(), 'u', 'nope')).toThrow(
      expect.objectContaining({ reason: 'malformed_envelope' })
    );
  });

  it('refuses legacy rows when legacy is disabled', () => {
    const iv = Buffer.alloc(16).toString('base64');
    const tag = Buffer.alloc(16).toString('base64');
    expect(() => decryptEnvelope(ring({ allowLegacy: false }), 'u', `${iv}:${tag}:AAAA`)).toThrow(
      expect.objectContaining({ reason: 'legacy_not_allowed' })
    );
  });

  it('warns for a short previous secret but still derives a key', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const key = derivePreviousKey('short', 'salt', new Logger('t'));
    expect(key).toHaveLength(32);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
