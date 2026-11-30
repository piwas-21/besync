/**
 * Replace one photo with a new local JPEG without ever leaving the person with fewer photos than
 * they had, as far as the server allows. The API is injected so the order of the calls is tested
 * without a network.
 *
 * Below the cap (the server counts every row, so a sixth photo would be refused): upload the new
 * photo, move it into the old slot (old last), make it main when the old one was, then delete the old.
 * At the cap: keep a local copy of the old photo, delete it, upload the new one and place it; when
 * the upload fails, upload the copy again so the slot is not lost.
 */

import type { PhotoRecord } from '../../../api/photos';
import { placeAt } from './photoGridModel';

export interface ReplaceApi {
  upload(fileUri: string): Promise<PhotoRecord>;
  reorder(photoIds: string[]): Promise<unknown>;
  setPrimary(photoId: string): Promise<unknown>;
  remove(photoId: string): Promise<void>;
}

export interface ReplaceDeps {
  api: ReplaceApi;
  /** Downloads the photo to a local file and returns its uri (only used at the cap). */
  cacheOldPhoto(url: string): Promise<string>;
  /** Removes a cached copy; failures are ignored. */
  discardCache(fileUri: string): void;
  maxPhotos: number;
}

export interface ReplaceInput {
  /** Every photo the server holds, in display order (nothing pending removal). */
  photos: readonly PhotoRecord[];
  oldId: string;
  /** The prepared JPEG of the new photo. */
  newUri: string;
}

export type ReplaceOutcome =
  /** Done. */
  | { status: 'ok' }
  /** A step failed before anything on the server changed. */
  | { status: 'unchanged' }
  /** Below the cap: the new photo is in but the old one could not be moved out / removed. */
  | { status: 'partial' }
  /** At the cap: the old photo is gone and the new (or restored) one is in, but not in the right slot. */
  | { status: 'misplaced' }
  /** At the cap the new upload failed and the old photo was uploaded again. */
  | { status: 'restored' }
  /** At the cap the new upload failed and the old photo could not be uploaded again either. */
  | { status: 'lost' };

const ok: ReplaceOutcome = { status: 'ok' };

export async function replacePhoto(deps: ReplaceDeps, input: ReplaceInput): Promise<ReplaceOutcome> {
  const index = input.photos.findIndex((p) => p.id === input.oldId);
  if (index < 0) return { status: 'unchanged' };
  const old = input.photos[index];
  const wasMain = index === 0 || old.isPrimary;
  const ids = input.photos.map((p) => p.id);

  return input.photos.length >= deps.maxPhotos
    ? replaceAtCap(deps, input.newUri, old, index, wasMain, ids)
    : replaceBelowCap(deps, input.newUri, old, index, wasMain, ids);
}

async function replaceBelowCap(
  deps: ReplaceDeps,
  newUri: string,
  old: PhotoRecord,
  index: number,
  wasMain: boolean,
  ids: string[],
): Promise<ReplaceOutcome> {
  const { api } = deps;
  let uploaded: PhotoRecord;
  try {
    uploaded = await api.upload(newUri);
  } catch {
    return { status: 'unchanged' };
  }
  try {
    // New photo into the old slot, the old one last, so nothing else moves.
    const withoutOld = ids.filter((id) => id !== old.id);
    await api.reorder([...placeAt(withoutOld, uploaded.id, index), old.id]);
    if (wasMain) await api.setPrimary(uploaded.id);
    await api.remove(old.id);
    return ok;
  } catch {
    return { status: 'partial' };
  }
}

async function replaceAtCap(
  deps: ReplaceDeps,
  newUri: string,
  old: PhotoRecord,
  index: number,
  wasMain: boolean,
  ids: string[],
): Promise<ReplaceOutcome> {
  const { api } = deps;
  // The copy is taken before anything is deleted: no copy, no delete.
  let cachedUri: string;
  try {
    cachedUri = await deps.cacheOldPhoto(old.url);
  } catch {
    return { status: 'unchanged' };
  }

  try {
    try {
      await api.remove(old.id);
    } catch {
      return { status: 'unchanged' };
    }

    const withoutOld = ids.filter((id) => id !== old.id);
    let uploaded: PhotoRecord | null = null;
    let restored = false;
    try {
      uploaded = await api.upload(newUri);
    } catch {
      try {
        uploaded = await api.upload(cachedUri);
        restored = true;
      } catch {
        return { status: 'lost' };
      }
    }

    try {
      await api.reorder(placeAt(withoutOld, uploaded.id, index));
      if (wasMain) await api.setPrimary(uploaded.id);
    } catch {
      // The old photo's copy went back in: say that, not that the new one is misplaced.
      return restored ? { status: 'restored' } : { status: 'misplaced' };
    }
    return restored ? { status: 'restored' } : ok;
  } finally {
    deps.discardCache(cachedUri);
  }
}
