import * as realBcrypt from 'bcrypt';
import { fastBcrypt, TEST_BCRYPT_ROUNDS } from './fast-bcrypt';

describe('fastBcrypt', () => {
  const fast = fastBcrypt();

  it('caps a numeric cost at TEST_BCRYPT_ROUNDS', async () => {
    const hash = await fast.hash('pw', 12);

    expect(hash).toMatch(/^\$2[aby]\$04\$/);
    expect(await realBcrypt.compare('pw', hash)).toBe(true);
  });

  it('leaves a numeric cost below the cap unchanged', async () => {
    const hash = await fast.hash('pw', 4);

    expect(hash).toMatch(/^\$2[aby]\$04\$/);
  });

  it('caps the cost of a salt string and the hash still verifies', async () => {
    const salt = await realBcrypt.genSalt(12);
    expect(salt).toMatch(/^\$2[aby]\$12\$/);

    const hash = await fast.hash('pw', salt);

    expect(hash).toMatch(/^\$2[aby]\$04\$/);
    // the 22-char salt is kept
    expect(hash.slice(7, 29)).toBe(salt.slice(7, 29));
    expect(await realBcrypt.compare('pw', hash)).toBe(true);
    expect(await realBcrypt.compare('other', hash)).toBe(false);
  });

  it('leaves a salt string with a cost at or below the cap unchanged', async () => {
    const salt = await realBcrypt.genSalt(TEST_BCRYPT_ROUNDS);

    const hash = await fast.hash('pw', salt);

    expect(hash.startsWith(salt)).toBe(true);
    expect(await realBcrypt.compare('pw', hash)).toBe(true);
  });

  it('passes a malformed salt string through to bcrypt', async () => {
    await expect(fast.hash('pw', 'not-a-salt')).rejects.toThrow();
    await expect(realBcrypt.hash('pw', 'not-a-salt')).rejects.toThrow();
  });
});
