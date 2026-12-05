import {
  chatVoiceKey,
  chatVoiceUploadKey,
  finalPhotoKey,
  isNotFoundError,
  isSafeFolderPrefix,
  photoKey,
  stagingKey,
  verificationKey,
  voiceKey,
} from './storage-keys';

describe('isSafeFolderPrefix', () => {
  it.each([
    ['photos/u1/', true],
    ['photos/', false],
    ['photos/u1', false],
    ['photos//', false],
    ['', false],
  ])('%s -> %s', (prefix, expected) => {
    expect(isSafeFolderPrefix(prefix)).toBe(expected);
  });
});

describe('isNotFoundError', () => {
  it('recognises the not-found shapes only', () => {
    expect(isNotFoundError({ name: 'NotFound' })).toBe(true);
    expect(isNotFoundError({ name: 'NoSuchKey' })).toBe(true);
    expect(isNotFoundError({ $metadata: { httpStatusCode: 404 } })).toBe(true);
    expect(isNotFoundError({ name: 'AccessDenied', $metadata: { httpStatusCode: 403 } })).toBe(
      false
    );
    expect(isNotFoundError(undefined)).toBe(false);
  });
});

describe('key layouts', () => {
  it('builds the fixed keys', () => {
    expect(photoKey('u', 'p')).toBe('photos/u/p.jpg');
    expect(photoKey('u', 'p', 'png')).toBe('photos/u/p.png');
    expect(stagingKey('u', 'p')).toBe('staging/u/p.jpg');
    expect(voiceKey('u', 'v')).toBe('voice/u/v.m4a');
  });

  it('builds time and random keys', () => {
    jest.spyOn(Date, 'now').mockReturnValue(42);
    expect(verificationKey('u')).toBe('verification/u/42.jpg');
    jest.restoreAllMocks();
    expect(finalPhotoKey('u', 'p')).toMatch(/^photos\/u\/p-[0-9a-f]{32}\.jpg$/);
    expect(finalPhotoKey('u', 'p')).not.toBe(finalPhotoKey('u', 'p'));
    expect(chatVoiceUploadKey('u')).toMatch(/^voice\/u\/chat-upload\/[0-9a-f-]{36}\.m4a$/);
    expect(chatVoiceKey('u')).toMatch(/^voice\/u\/chat\/[0-9a-f-]{36}\.m4a$/);
  });
});
