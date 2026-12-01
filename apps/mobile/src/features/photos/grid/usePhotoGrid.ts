/**
 * State and actions of the profile photo grid: load, drag / move / make-main (optimistic, rolled
 * back on failure), remove with a timed Undo, add, and replace.
 *
 * Server writes go out one after another. The display order is `order` ascending with the primary
 * photo first and is never written on load; the photo in the first slot is the main one.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import { photosApi, MAX_PHOTOS, type PhotoRecord } from '../../../api/photos';
import { useToast } from '../../../design';
import { t } from '../../../i18n';
import { track } from '../../../services/analytics';
import { pickImage, type PhotoSource } from '../../../utils/pickImage';
import {
  applyOrder,
  hideForRemoval,
  makeMainOrder,
  mainChanged,
  moveByOffset,
  normalizeAfterDrop,
  reorderPayload,
  restoreRemoval,
  sameOrder,
  toDisplayOrder,
  type PendingRemoval,
} from './photoGridModel';
import { cachePhoto, discardCachedPhoto } from './photoCache';
import { replacePhoto, type ReplaceApi, type ReplaceOutcome } from './replacePhoto';

/** How long a removed photo can be brought back. */
export const UNDO_MS = 5000;
/** The same, when a screen reader is on (it needs time to read the toast and find Undo). */
export const UNDO_MS_SCREEN_READER = 10000;

export type PhotoGridApi = ReplaceApi & { list(): Promise<PhotoRecord[]> };

export interface PhotoGridOptions {
  api?: PhotoGridApi;
  /** The person's selfie verification is active: changing the main photo removes it. */
  verified: boolean;
  /** Asks the one-line question; resolves true to go ahead. */
  confirmMainChange: () => Promise<boolean>;
  /** Called after a main-photo change that cost the verified badge (reload the user). */
  onMainChanged?: () => void;
  /** A pending removal reached the server (the Undo window ended or the screen asked for it). */
  onRemovalCommitted?: () => void;
  pick?: (source: PhotoSource) => Promise<string | null>;
  /** Runs before an upload leaves the device (onboarding creates the profile here; /photos needs one). */
  prepare?: () => Promise<void>;
  cache?: { cachePhoto: (url: string) => Promise<string>; discardCachedPhoto: (uri: string) => void };
}

interface PendingState {
  removal: PendingRemoval;
  timer: ReturnType<typeof setTimeout>;
}

const REPLACE_MESSAGES: Record<Exclude<ReplaceOutcome['status'], 'ok'>, Parameters<typeof t>[0]> = {
  unchanged: 'editProfile.photos.error.replace',
  partial: 'editProfile.photos.error.replacePartial',
  misplaced: 'editProfile.photos.error.replaceMisplaced',
  restored: 'editProfile.photos.error.replaceRestored',
  lost: 'editProfile.photos.error.replaceLost',
};

export function usePhotoGrid(options: PhotoGridOptions) {
  const { api = photosApi, verified, confirmMainChange, onMainChanged, onRemovalCommitted, pick = pickImage, prepare } = options;
  const cache = options.cache ?? { cachePhoto, discardCachedPhoto };
  const toast = useToast();

  const [photos, setPhotosState] = useState<PhotoRecord[]>([]);
  const photosRef = useRef<PhotoRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [layoutVersion, setLayoutVersion] = useState(0);

  const pendingRef = useRef<PendingState | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const screenReaderRef = useRef(false);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  // Bumped when a queued write fails: writes queued before that are dropped (the reload shows the truth).
  const epochRef = useRef(0);
  // Counts the reorder jobs queued so far: a reload that started before a newer job must not overwrite it.
  const jobSeqRef = useRef(0);
  // A list has been shown at least once: a later failed reload keeps it and only toasts.
  const loadedRef = useRef(false);
  // The latest options, so long async flows never use a stale confirm / api / flag.
  const latest = useRef({ api, verified, confirmMainChange, onMainChanged, onRemovalCommitted, pick, prepare, cache, toast });
  latest.current = { api, verified, confirmMainChange, onMainChanged, onRemovalCommitted, pick, prepare, cache, toast };

  const setPhotos = useCallback((next: PhotoRecord[]) => {
    photosRef.current = next;
    setPhotosState(next);
  }, []);

  const showError = useCallback((key: Parameters<typeof t>[0]) => {
    latest.current.toast.show({ message: t(key), tone: 'error' });
  }, []);

  /**
   * Reloads from the server (the pending-removal photo stays hidden). With `skipIfNewerJob` the
   * result is dropped when a reorder was queued while the request was out (it would undo that drag).
   */
  const refresh = useCallback(
    async (opts?: { skipIfNewerJob?: boolean }) => {
      const startedAt = jobSeqRef.current;
      try {
        const list = await latest.current.api.list();
        if (!mountedRef.current) return;
        loadedRef.current = true;
        if (opts?.skipIfNewerJob && jobSeqRef.current !== startedAt) return;
        const hiddenId = pendingRef.current?.removal.photo.id;
        setPhotos(toDisplayOrder(list).filter((p) => p.id !== hiddenId));
        setLoadFailed(false);
      } catch (err) {
        if (!mountedRef.current) return;
        // 404 = no profile yet: an empty grid, not an error.
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          loadedRef.current = true;
          setPhotos([]);
        } else if (loadedRef.current) {
          // The grid on screen is still right: keep it and say the refresh failed.
          showError('editProfile.photos.loadFailed');
        } else {
          setLoadFailed(true);
        }
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [setPhotos, showError],
  );

  const reload = useCallback(async () => {
    setIsLoading(true);
    await refresh();
  }, [refresh]);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => {
      mountedRef.current = false;
      const pending = pendingRef.current;
      if (pending) {
        clearTimeout(pending.timer);
        pendingRef.current = null;
        // Leaving the screen is the end of the Undo window: the DELETE goes out, nobody waits for it.
        void latest.current.api.remove(pending.removal.photo.id).catch(() => undefined);
      }
    };
  }, [refresh]);

  useEffect(() => {
    let subscription: { remove(): void } | undefined;
    try {
      void AccessibilityInfo.isScreenReaderEnabled()
        .then((on) => {
          screenReaderRef.current = on;
        })
        .catch(() => undefined);
      subscription = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => {
        screenReaderRef.current = on;
      });
    } catch {
      // no accessibility module: the short window applies
    }
    return () => subscription?.remove();
  }, []);

  /** Runs server writes one after another so two quick drags never overlap. */
  const enqueue = useCallback((job: () => Promise<void>) => {
    const epoch = epochRef.current;
    const run = () => (epoch === epochRef.current ? job() : Promise.resolve());
    chainRef.current = chainRef.current.then(run, run);
    return chainRef.current;
  }, []);

  const bumpLayout = useCallback(() => setLayoutVersion((v) => v + 1), []);

  const commitPending = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    const { photo, index } = pending.removal;
    try {
      await latest.current.api.remove(photo.id);
      if (index === 0 && latest.current.verified) latest.current.onMainChanged?.();
      latest.current.onRemovalCommitted?.();
    } catch (err) {
      // Already gone on the server: that is what was asked for.
      if ((err as { response?: { status?: number } })?.response?.status === 404) {
        latest.current.onRemovalCommitted?.();
        return;
      }
      if (!mountedRef.current) return;
      setPhotos(restoreRemoval(photosRef.current, pending.removal));
      showError('editProfile.photos.error.remove');
    }
  }, [setPhotos, showError]);

  /** Sets a new order of the visible photos; false when the person declined or nothing changed. */
  const changeOrder = useCallback(
    async (nextIds: string[]): Promise<boolean> => {
      const before = photosRef.current;
      const beforeIds = before.map((p) => p.id);
      if (sameOrder(beforeIds, nextIds)) return false;
      if (nextIds.length !== beforeIds.length) {
        // The grid and the list disagree: show the list again.
        bumpLayout();
        return false;
      }
      const changesMain = mainChanged(beforeIds, nextIds);
      const losesBadge = changesMain && latest.current.verified;
      if (losesBadge && !(await latest.current.confirmMainChange())) {
        bumpLayout();
        return false;
      }
      setPhotos(applyOrder(before, nextIds));
      jobSeqRef.current += 1;
      const pendingIds = pendingRef.current ? [pendingRef.current.removal.photo.id] : [];
      void enqueue(async () => {
        try {
          await latest.current.api.reorder(reorderPayload(nextIds, pendingIds));
          if (changesMain) await latest.current.api.setPrimary(nextIds[0]);
          if (losesBadge) latest.current.onMainChanged?.();
        } catch {
          epochRef.current += 1;
          if (!mountedRef.current) return;
          setPhotos(before);
          bumpLayout();
          showError('editProfile.photos.error.reorder');
          await refresh({ skipIfNewerJob: true });
        }
      });
      return true;
    },
    [bumpLayout, enqueue, refresh, setPhotos, showError],
  );

  /** A drop in the grid: the keys of all six slots in their new order. */
  const drop = useCallback((slotKeys: readonly string[]) => changeOrder(normalizeAfterDrop(slotKeys)), [changeOrder]);

  const move = useCallback(
    (photoId: string, delta: -1 | 1) => {
      const ids = photosRef.current.map((p) => p.id);
      return changeOrder(moveByOffset(ids, ids.indexOf(photoId), delta));
    },
    [changeOrder],
  );

  const makeMain = useCallback(
    (photoId: string) => changeOrder(makeMainOrder(photosRef.current.map((p) => p.id), photoId)),
    [changeOrder],
  );

  const undoRemoval = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current = null;
    setPhotos(restoreRemoval(photosRef.current, pending.removal));
    // Back in the first slot may disagree with the server's primary (another photo was made main meanwhile).
    if (pending.removal.index === 0) void enqueue(() => refresh());
  }, [enqueue, refresh, setPhotos]);

  const remove = useCallback(
    async (photoId: string) => {
      const current = photosRef.current;
      const index = current.findIndex((p) => p.id === photoId);
      if (index < 0) return;
      if (index === 0 && latest.current.verified && !(await latest.current.confirmMainChange())) return;
      // A second removal ends the first one's Undo window.
      if (pendingRef.current) void commitPending();
      const hidden = hideForRemoval(photosRef.current, photoId);
      if (!hidden) return;
      setPhotos(hidden.visible);
      const duration = screenReaderRef.current ? UNDO_MS_SCREEN_READER : UNDO_MS;
      const timer = setTimeout(() => void commitPending(), duration);
      pendingRef.current = { removal: hidden.pending, timer };
      latest.current.toast.show({
        message: t('editProfile.photos.removed'),
        durationMs: duration,
        action: { label: t('editProfile.photos.undo'), onPress: undoRemoval },
      });
    },
    [commitPending, setPhotos, undoRemoval],
  );

  const add = useCallback(
    async (source: PhotoSource) => {
      if (busyRef.current) return;
      if (photosRef.current.length >= MAX_PHOTOS) {
        Alert.alert(t('photos.limitTitle'), t('photos.limitBody', { max: MAX_PHOTOS }));
        return;
      }
      busyRef.current = true;
      try {
        const uri = await latest.current.pick(source);
        if (uri === null) return;
        await chainRef.current;
        await commitPending();
        setUploading(true);
        await latest.current.prepare?.();
        await latest.current.api.upload(uri);
        track('profile_photo_added');
        await refresh();
      } catch {
        if (mountedRef.current) showError('editProfile.photos.error.upload');
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setUploading(false);
      }
    },
    [commitPending, refresh, showError],
  );

  const replace = useCallback(
    async (photoId: string, source: PhotoSource) => {
      if (busyRef.current) return;
      const index = photosRef.current.findIndex((p) => p.id === photoId);
      if (index < 0) return;
      const wasMain = index === 0;
      if (wasMain && latest.current.verified && !(await latest.current.confirmMainChange())) return;
      busyRef.current = true;
      try {
        // Pick and prepare first: cancelling changes nothing.
        const uri = await latest.current.pick(source);
        if (uri === null) return;
        await chainRef.current;
        await commitPending();
        setBusyId(photoId);
        const { api: serverApi, cache: files } = latest.current;
        const outcome = await replacePhoto(
          {
            api: serverApi,
            cacheOldPhoto: files.cachePhoto,
            discardCache: files.discardCachedPhoto,
            maxPhotos: MAX_PHOTOS,
          },
          { photos: photosRef.current, oldId: photoId, newUri: uri },
        );
        if (!mountedRef.current) return;
        if (outcome.status === 'ok') {
          track('profile_photo_added');
        } else {
          showError(REPLACE_MESSAGES[outcome.status]);
        }
        if (wasMain && latest.current.verified && outcome.status !== 'unchanged') latest.current.onMainChanged?.();
        if (outcome.status !== 'unchanged') await refresh();
      } catch {
        // The picker or the image preparation failed: nothing was sent.
        if (mountedRef.current) showError('editProfile.photos.error.replace');
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusyId(null);
      }
    },
    [commitPending, refresh, showError],
  );

  return {
    photos,
    isLoading,
    loadFailed,
    uploading,
    busyId,
    layoutVersion,
    canAdd: photos.length < MAX_PHOTOS,
    reload,
    commitPending,
    drop,
    move,
    makeMain,
    remove,
    add,
    replace,
  };
}
