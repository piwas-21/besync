/**
 * Test helper: real bcrypt with the work factor capped, for unit specs.
 *
 * Production hashes at cost 12 (a few hundred ms per hash or compare on one core). Specs that
 * run several of those can pass jest's 5 s timeout under parallel load (T-077). This module keeps
 * the real algorithm and lets spies see the real arguments (the service still asks for cost 12);
 * only the rounds `hash` actually runs are capped at TEST_BCRYPT_ROUNDS (the service only uses
 * the async `hash`; `hashSync` is left real so specs can build fixtures with an explicit cost).
 * The cap applies to a numeric cost and to a salt string such as `genSalt(12)` (`$2b$12$<22 chars>`):
 * the cost digits of the salt are rewritten, prefix and salt characters are kept. A string that
 * is not a bcrypt salt is passed through untouched.
 *
 * A compare against a hash that is already cost 12 (the service's dummy hash for unknown emails)
 * still costs cost 12: the rounds live in the hash. Specs that do not assert on that compare can
 * stub it with `jest.spyOn(bcrypt, 'compare')`.
 *
 * Usage, at the top of a spec (jest hoists it above the imports):
 *   jest.mock('bcrypt', () => jest.requireActual('../testing/fast-bcrypt').fastBcrypt());
 *
 * Test-only; never import from production code.
 */

import type * as Bcrypt from 'bcrypt';

export const TEST_BCRYPT_ROUNDS = 4;

const SALT_PREFIX = /^(\$2[abxy]\$)(\d{2})(\$.{22})/;

function capSalt(salt: string): string {
  const match = SALT_PREFIX.exec(salt);
  if (!match) return salt;
  const [, prefix = '', cost = ''] = match;
  if (Number(cost) <= TEST_BCRYPT_ROUNDS) return salt;
  const capped = String(TEST_BCRYPT_ROUNDS).padStart(2, '0');
  return `${prefix}${capped}${salt.slice(prefix.length + 2)}`;
}

export function fastBcrypt(): typeof Bcrypt {
  const real = jest.requireActual<typeof Bcrypt>('bcrypt');
  const cap = (saltOrRounds: string | number) =>
    typeof saltOrRounds === 'number'
      ? Math.min(saltOrRounds, TEST_BCRYPT_ROUNDS)
      : capSalt(saltOrRounds);

  return {
    ...real,
    hash: ((data: string | Buffer, saltOrRounds: string | number) =>
      real.hash(data, cap(saltOrRounds))) as typeof real.hash,
  };
}
