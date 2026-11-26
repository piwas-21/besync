import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { loadEnvFiles } from './load-env-files';
import { resolveDatabaseUrl } from '../prisma/database-url';

describe('loadEnvFiles', () => {
  const keys = ['NODE_ENV', 'DATABASE_URL', 'LEF_ONLY_IN_ENV', 'LEF_BOTH'];
  let dir: string;
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'besync-env-'));
    saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    keys.forEach((k) => delete process.env[k]);
  });

  afterEach(() => {
    keys.forEach((k) => {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('values only in .env make resolution use DATABASE_URL and NODE_ENV=production', () => {
    fs.writeFileSync(
      path.join(dir, '.env'),
      'NODE_ENV=production\nDATABASE_URL=postgresql://a:b@db:5432/x\n',
    );
    expect(() => resolveDatabaseUrl(process.env)).toThrow(/DATABASE_URL is not set/);
    loadEnvFiles(dir);
    expect(process.env.NODE_ENV).toBe('production');
    expect(resolveDatabaseUrl(process.env)).toBe('postgresql://a:b@db:5432/x');
  });

  it('.env.local wins over .env and real environment variables are not overridden', () => {
    process.env.NODE_ENV = 'test';
    fs.writeFileSync(path.join(dir, '.env.local'), 'LEF_BOTH=local\n');
    fs.writeFileSync(
      path.join(dir, '.env'),
      'LEF_BOTH=base\nLEF_ONLY_IN_ENV=1\nNODE_ENV=production\n',
    );
    loadEnvFiles(dir);
    expect(process.env.LEF_BOTH).toBe('local');
    expect(process.env.LEF_ONLY_IN_ENV).toBe('1');
    expect(process.env.NODE_ENV).toBe('test');
  });

  it('missing files are ignored', () => {
    expect(() => loadEnvFiles(dir)).not.toThrow();
  });
});
