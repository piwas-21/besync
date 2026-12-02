import { Image } from 'expo-image';

/**
 * Starts fetching photos into expo-image's cache. Fire and forget: a failure only means the photo
 * loads when it is shown. The API sends no blurhash or dominant colour yet, so the placeholder is
 * the card's surface colour.
 */
export function prefetchPhotos(urls: readonly string[]): void {
  const wanted = urls.filter((url) => url.length > 0);
  if (wanted.length === 0) return;
  try {
    const result = Image.prefetch?.([...wanted]);
    if (result && typeof result.catch === 'function') result.catch(() => undefined);
  } catch {
    // A missing native module never breaks the deck.
  }
}
