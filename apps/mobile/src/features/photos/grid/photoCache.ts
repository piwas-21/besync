import { File, Paths } from 'expo-file-system';

/**
 * Downloads a photo to the app cache and returns the local uri. Used before a photo is deleted so
 * it can be uploaded again if its replacement fails.
 */
export async function cachePhoto(url: string): Promise<string> {
  const target = new File(Paths.cache, `replace-${Date.now()}.jpg`);
  const file = await File.downloadFileAsync(url, target);
  return file.uri;
}

/** Removes a cached copy; a failure only leaves a small cache file behind. */
export function discardCachedPhoto(fileUri: string): void {
  try {
    new File(fileUri).delete();
  } catch {
    // the cache is cleaned by the OS
  }
}
