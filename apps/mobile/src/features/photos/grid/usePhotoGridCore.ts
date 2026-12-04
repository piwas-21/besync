/**
 * The shared core of `usePhotoGrid`: the list on screen, the refs every action reads, loading from
 * the server, and the queue that runs server writes one after another. The actions live in
 * `usePhotoGrid`, `usePhotoRemoval` and `usePhotoUploads`.
 */

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { AccessibilityInfo } from 'react-native';
import { photosApi, type PhotoRecord } from '../../../api/photos';
import { useToast } from '../../../design';
import { t } from '../../../i18n';
import { pickImage } from '../../../utils/pickImage';
import { toDisplayOrder } from './photoGridModel';
import { cachePhoto, discardCachedPhoto } from './photoCache';
import type { PendingState, PhotoGridOptions } from './photoGridTypes';

type Latest = Required<Pick<PhotoGridOptions, 'api' | 'verified' | 'confirmMainChange' | 'pick' | 'cache'>> &
  Pick<PhotoGridOptions, 'onMainChanged' | 'onRemovalCommitted' | 'prepare'> & { toast: ReturnType<typeof useToast> };

export interface PhotoGridCore {
  photos: PhotoRecord[];
  isLoading: boolean;
  loadFailed: boolean;
  layoutVersion: number;
  photosRef: MutableRefObject<PhotoRecord[]>;
  pendingRef: MutableRefObject<PendingState | null>;
  mountedRef: MutableRefObject<boolean>;
  screenReaderRef: MutableRefObject<boolean>;
  chainRef: MutableRefObject<Promise<void>>;
  epochRef: MutableRefObject<number>;
  jobSeqRef: MutableRefObject<number>;
  /** The latest options, so long async flows never use a stale confirm / api / flag. */
  latest: MutableRefObject<Latest>;
  setPhotos: (next: PhotoRecord[]) => void;
  showError: (key: Parameters<typeof t>[0]) => void;
  refresh: (opts?: { skipIfNewerJob?: boolean }) => Promise<void>;
  reload: () => Promise<void>;
  enqueue: (job: () => Promise<void>) => Promise<void>;
  bumpLayout: () => void;
}

export function usePhotoGridCore(options: PhotoGridOptions): PhotoGridCore {
  const { api = photosApi, verified, confirmMainChange, onMainChanged, onRemovalCommitted, pick = pickImage, prepare } = options;
  const cache = options.cache ?? { cachePhoto, discardCachedPhoto };
  const toast = useToast();

  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const photosRef = useRef<PhotoRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [layoutVersion, setLayoutVersion] = useState(0);

  const pendingRef = useRef<PendingState | null>(null);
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
  const latest = useRef<Latest>({ api, verified, confirmMainChange, onMainChanged, onRemovalCommitted, pick, prepare, cache, toast });
  latest.current = { api, verified, confirmMainChange, onMainChanged, onRemovalCommitted, pick, prepare, cache, toast };

  const commitPhotos = useCallback((next: PhotoRecord[]) => {
    photosRef.current = next;
    setPhotos(next);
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
        commitPhotos(toDisplayOrder(list).filter((p) => p.id !== hiddenId));
        setLoadFailed(false);
      } catch (err) {
        if (!mountedRef.current) return;
        // 404 = no profile yet: an empty grid, not an error.
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          loadedRef.current = true;
          commitPhotos([]);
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
    [commitPhotos, showError],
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

  return {
    photos,
    isLoading,
    loadFailed,
    layoutVersion,
    photosRef,
    pendingRef,
    mountedRef,
    screenReaderRef,
    chainRef,
    epochRef,
    jobSeqRef,
    latest,
    setPhotos: commitPhotos,
    showError,
    refresh,
    reload,
    enqueue,
    bumpLayout,
  };
}
