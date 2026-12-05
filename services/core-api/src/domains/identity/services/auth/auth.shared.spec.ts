import * as bcrypt from 'bcrypt';
import { DUMMY_PASSWORD_HASH, PASSWORD_HASH_COST } from './auth.shared';

describe('DUMMY_PASSWORD_HASH', () => {
  it('is a bcrypt hash at the stored-password cost, so the unknown-email compare costs the same', () => {
    expect(PASSWORD_HASH_COST).toBe(12);
    expect(DUMMY_PASSWORD_HASH).toMatch(/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/);
    expect(bcrypt.getRounds(DUMMY_PASSWORD_HASH)).toBe(PASSWORD_HASH_COST);
  });

  it('is generated per process from a random value, not a fixed literal', () => {
    let other = '';
    jest.isolateModules(() => {
      other = (jest.requireActual('./auth.shared') as typeof import('./auth.shared'))
        .DUMMY_PASSWORD_HASH;
    });

    expect(other).toMatch(/^\$2[aby]\$12\$/);
    expect(other).not.toBe(DUMMY_PASSWORD_HASH);
  });
});
