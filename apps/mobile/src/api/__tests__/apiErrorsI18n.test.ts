const mockPost = jest.fn();
jest.mock('../client', () => ({
  __esModule: true,
  default: { post: (...a: unknown[]) => mockPost(...a) },
}));
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));

import { getSafetyErrorMessage } from '../safety';
import { photosApi } from '../photos';
import { assertAllowedImageType } from '../../utils/imageUpload';
import { setLocaleForTests } from '../../i18n';

afterEach(() => {
  setLocaleForTests(null);
  jest.restoreAllMocks();
});

describe('getSafetyErrorMessage', () => {
  const rateLimited = { response: { status: 429 } };

  it('explains the hourly report limit on 429, in English and Dutch', () => {
    setLocaleForTests('en');
    expect(getSafetyErrorMessage(rateLimited, 'fallback')).toBe(
      "You've sent a lot of reports recently. Please try again later.",
    );
    setLocaleForTests('nl');
    expect(getSafetyErrorMessage(rateLimited, 'terugval')).toBe(
      'Je hebt de laatste tijd veel meldingen gedaan. Probeer het later opnieuw.',
    );
  });

  it('returns the caller fallback for any other failure', () => {
    setLocaleForTests('en');
    expect(getSafetyErrorMessage({ response: { status: 500 } }, 'fallback')).toBe('fallback');
    expect(getSafetyErrorMessage(new Error('x'), 'fallback')).toBe('fallback');
    expect(getSafetyErrorMessage(null, 'fallback')).toBe('fallback');
  });
});

describe('photosApi.putToPresignedUrl', () => {
  const stubFetch = (putStatus: number) => {
    const ok = putStatus >= 200 && putStatus < 300;
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ blob: async () => 'blob' } as unknown as Response)
      .mockResolvedValueOnce({ ok, status: putStatus } as Response);
  };

  it('resolves when the upload succeeds', async () => {
    setLocaleForTests('en');
    stubFetch(200);
    await expect(photosApi.putToPresignedUrl('https://r2.test/u', 'file:///a.jpg', 'image/jpeg')).resolves.toBeUndefined();
  });

  it('throws "Upload failed (status)" in English and Dutch', async () => {
    setLocaleForTests('en');
    stubFetch(403);
    await expect(photosApi.putToPresignedUrl('u', 'f', 'image/jpeg')).rejects.toThrow('Upload failed (403)');
    setLocaleForTests('nl');
    stubFetch(500);
    await expect(photosApi.putToPresignedUrl('u', 'f', 'image/jpeg')).rejects.toThrow('Uploaden mislukt (500)');
  });
});

describe('assertAllowedImageType', () => {
  it.each([
    ['image/jpeg', 'file:///a.jpg'],
    ['image/PNG', 'file:///a.png'],
    [undefined, 'file:///a.HEIC?x=1'],
    [null, 'file:///a.webp'],
  ])('accepts %s for %s', (mimeType, uri) => {
    expect(() => assertAllowedImageType({ uri, mimeType })).not.toThrow();
  });

  it.each([
    ['image/gif', 'file:///a.gif'],
    [undefined, 'file:///a.bmp'],
    [undefined, 'file:///noextension'],
  ])('rejects %s for %s with the translated message', (mimeType, uri) => {
    setLocaleForTests('en');
    expect(() => assertAllowedImageType({ uri, mimeType })).toThrow(
      'Unsupported image type. Please choose a JPEG, PNG, WebP or HEIC photo.',
    );
    setLocaleForTests('nl');
    expect(() => assertAllowedImageType({ uri, mimeType })).toThrow(
      'Dit afbeeldingstype wordt niet ondersteund. Kies een JPEG-, PNG-, WebP- of HEIC-foto.',
    );
  });
});
