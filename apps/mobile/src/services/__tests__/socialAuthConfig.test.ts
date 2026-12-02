import {
  appleDisplayName,
  googleReversedClientId,
  isAppleAvailableFor,
  isGoogleConfiguredFor,
  normalizeClientId,
  pickGoogleClientId,
} from '../socialAuthConfig';

const ids = {
  ios: 'ios-123.apps.googleusercontent.com',
  android: 'and-456.apps.googleusercontent.com',
  web: 'web-789.apps.googleusercontent.com',
};

describe('normalizeClientId', () => {
  it.each([undefined, null, '', '   '])('treats %p as unset', (value) => {
    expect(normalizeClientId(value)).toBeUndefined();
  });
  it('trims a real value', () => {
    expect(normalizeClientId('  abc  ')).toBe('abc');
  });
});

describe('pickGoogleClientId / isGoogleConfiguredFor', () => {
  it('picks the client id of the current platform', () => {
    expect(pickGoogleClientId('ios', ids)).toBe(ids.ios);
    expect(pickGoogleClientId('android', ids)).toBe(ids.android);
    expect(pickGoogleClientId('web', ids)).toBe(ids.web);
  });

  it('is not configured without any env var (the app runs unchanged)', () => {
    expect(isGoogleConfiguredFor('ios', {})).toBe(false);
    expect(isGoogleConfiguredFor('android', {})).toBe(false);
    expect(isGoogleConfiguredFor('web', {})).toBe(false);
  });

  it('needs the client id of THIS platform, not just any of them', () => {
    expect(isGoogleConfiguredFor('ios', { android: ids.android, web: ids.web })).toBe(false);
    expect(isGoogleConfiguredFor('android', { ios: ids.ios })).toBe(false);
    expect(isGoogleConfiguredFor('ios', { ios: ids.ios })).toBe(true);
  });

  it('treats a blank value as unset', () => {
    expect(isGoogleConfiguredFor('ios', { ios: '  ' })).toBe(false);
  });

  it('is never configured on an unknown platform', () => {
    expect(isGoogleConfiguredFor('windows', ids)).toBe(false);
    expect(pickGoogleClientId('macos', ids)).toBeUndefined();
  });
});

describe('isAppleAvailableFor', () => {
  it('is offered on iOS only when the OS supports it', () => {
    expect(isAppleAvailableFor('ios', true)).toBe(true);
    expect(isAppleAvailableFor('ios', false)).toBe(false);
  });
  it('is never offered off iOS', () => {
    expect(isAppleAvailableFor('android', true)).toBe(false);
    expect(isAppleAvailableFor('web', true)).toBe(false);
  });
});

describe('googleReversedClientId', () => {
  it('reverses a Google client id into the iOS redirect scheme', () => {
    expect(googleReversedClientId('123-abc.apps.googleusercontent.com')).toBe(
      'com.googleusercontent.apps.123-abc',
    );
  });
  it('trims whitespace', () => {
    expect(googleReversedClientId('  123-abc.apps.googleusercontent.com ')).toBe(
      'com.googleusercontent.apps.123-abc',
    );
  });
  it.each(['', 'not-a-google-id', '.apps.googleusercontent.com', '123.example.com'])(
    'returns undefined for %p',
    (value) => {
      expect(googleReversedClientId(value)).toBeUndefined();
    },
  );
});

describe('appleDisplayName', () => {
  it('joins given and family name', () => {
    expect(appleDisplayName({ givenName: 'Ada', familyName: 'Lovelace' })).toBe('Ada Lovelace');
  });
  it('works with one part', () => {
    expect(appleDisplayName({ givenName: 'Ada', familyName: null })).toBe('Ada');
  });
  it.each([null, undefined, {}, { givenName: ' ', familyName: '' }])(
    'is undefined when Apple sent no name (%p)',
    (value) => {
      expect(appleDisplayName(value as never)).toBeUndefined();
    },
  );
});
