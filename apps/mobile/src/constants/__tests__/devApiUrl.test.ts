import { resolveDevApiUrl } from '../devApiUrl';

describe('resolveDevApiUrl', () => {
  it('uses the explicit override first, without a trailing slash', () => {
    expect(resolveDevApiUrl({ os: 'ios', hostUri: '192.168.1.5:8081', override: 'https://staging.example.test/api/v1/' })).toBe(
      'https://staging.example.test/api/v1',
    );
  });

  it('uses localhost on web', () => {
    expect(resolveDevApiUrl({ os: 'web', hostUri: '192.168.1.5:8081' })).toBe('http://localhost:3000/api/v1');
  });

  it('uses the Expo host machine on a phone', () => {
    expect(resolveDevApiUrl({ os: 'ios', hostUri: '192.168.1.61:8081' })).toBe('http://192.168.1.61:3000/api/v1');
    expect(resolveDevApiUrl({ os: 'android', hostUri: '10.0.0.7:8081/some/path' })).toBe('http://10.0.0.7:3000/api/v1');
  });

  it('falls back to emulator defaults without a host', () => {
    expect(resolveDevApiUrl({ os: 'android', hostUri: null })).toBe('http://10.0.2.2:3000/api/v1');
    expect(resolveDevApiUrl({ os: 'ios' })).toBe('http://localhost:3000/api/v1');
  });

  it('ignores a blank override', () => {
    expect(resolveDevApiUrl({ os: 'web', override: '   ' })).toBe('http://localhost:3000/api/v1');
  });
});
