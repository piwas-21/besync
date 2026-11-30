/**
 * Pure rules of the profile photo grid: what the person sees, in which order, and what is sent to
 * the server. No React, no API calls; the hook and the components only call into this.
 *
 * Server facts this relies on: `isPrimary` is a flag separate from `order`; reorder never changes
 * the primary photo; the first photo shown is the main one.
 */

import type { PhotoRecord } from '../../../api/photos';

export const SLOT_COUNT = 6;
export const GRID_COLUMNS = 3;

const EMPTY_PREFIX = 'empty-';

/** One cell of the 3 x 2 grid: a photo, or an empty "+" slot. */
export type GridSlot =
  | { key: string; kind: 'photo'; photo: PhotoRecord }
  | { key: string; kind: 'empty'; slot: number };

/** A photo hidden until its DELETE goes out (Undo puts it back at `index`). */
export interface PendingRemoval {
  photo: PhotoRecord;
  index: number;
}

/** What is shown: `order` ascending, with the primary photo moved to the front. Never written back. */
export function toDisplayOrder(photos: readonly PhotoRecord[]): PhotoRecord[] {
  const sorted = [...photos].sort((a, b) => a.order - b.order);
  const primary = sorted.findIndex((p) => p.isPrimary);
  if (primary <= 0) return sorted;
  return [sorted[primary], ...sorted.slice(0, primary), ...sorted.slice(primary + 1)];
}

/** The six cells: the photos first, then empty slots up to `count`. */
export function buildSlots(photos: readonly PhotoRecord[], count: number = SLOT_COUNT): GridSlot[] {
  const filled: GridSlot[] = photos.slice(0, count).map((photo) => ({ key: photo.id, kind: 'photo', photo }));
  const empty: GridSlot[] = [];
  for (let slot = filled.length; slot < count; slot += 1) {
    empty.push({ key: `${EMPTY_PREFIX}${slot}`, kind: 'empty', slot });
  }
  return [...filled, ...empty];
}

export const isEmptySlotKey = (key: string): boolean => key.startsWith(EMPTY_PREFIX);

/**
 * The photo ids after a drop. Whatever the sortable library did with the empty slots, filled
 * photos stay first (in the dropped order) and the empty slots stay behind them.
 */
export function normalizeAfterDrop(droppedKeys: readonly string[]): string[] {
  return droppedKeys.filter((key) => !isEmptySlotKey(key));
}

/** `ids` with the item at `from` moved to `to` (the same array when nothing moves). */
export function moveId<T>(ids: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Move one step earlier (-1) or later (+1); at either edge the order stays as it was. */
export function moveByOffset(ids: readonly string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta;
  if (target < 0 || target >= ids.length) return [...ids];
  return moveId(ids, index, target);
}

/** `id` first, everyone else behind it in their current order (unchanged for an unknown id). */
export function makeMainOrder(ids: readonly string[], id: string): string[] {
  const from = ids.indexOf(id);
  return from < 0 ? [...ids] : moveId(ids, from, 0);
}

export const sameOrder = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** True when the photo in the first slot differs, i.e. a different photo becomes the main one. */
export const mainChanged = (before: readonly string[], after: readonly string[]): boolean =>
  (before[0] ?? null) !== (after[0] ?? null);

/** The reorder payload: the visible photos, then the ones hidden for removal (the server counts them still). */
export function reorderPayload(visibleIds: readonly string[], pendingIds: readonly string[]): string[] {
  return [...visibleIds, ...pendingIds.filter((id) => !visibleIds.includes(id))];
}

/** Hide one photo for removal; returns what is left and what Undo needs to restore it. */
export function hideForRemoval(
  photos: readonly PhotoRecord[],
  id: string,
): { visible: PhotoRecord[]; pending: PendingRemoval } | null {
  const index = photos.findIndex((p) => p.id === id);
  if (index < 0) return null;
  return { visible: photos.filter((p) => p.id !== id), pending: { photo: photos[index], index } };
}

/** Undo: the hidden photo goes back to the index it had (clamped when the list got shorter). */
export function restoreRemoval(photos: readonly PhotoRecord[], pending: PendingRemoval): PhotoRecord[] {
  if (photos.some((p) => p.id === pending.photo.id)) return [...photos];
  const next = [...photos];
  next.splice(Math.min(pending.index, next.length), 0, pending.photo);
  return next;
}

/** The photos reordered to match `ids` (ids not in the list are ignored, photos not in `ids` are dropped). */
export function applyOrder(photos: readonly PhotoRecord[], ids: readonly string[]): PhotoRecord[] {
  const byId = new Map(photos.map((p) => [p.id, p]));
  return ids.flatMap((id) => {
    const photo = byId.get(id);
    return photo ? [photo] : [];
  });
}

/** `ids` with `newId` placed at `index` (used after an upload, which always lands last). */
export function placeAt(ids: readonly string[], newId: string, index: number): string[] {
  const rest = ids.filter((id) => id !== newId);
  const next = [...rest];
  next.splice(Math.min(Math.max(index, 0), next.length), 0, newId);
  return next;
}
