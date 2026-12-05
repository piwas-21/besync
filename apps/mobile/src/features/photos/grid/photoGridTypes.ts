/** Options, timings and messages of `usePhotoGrid`, shared by its parts. */
import type { PhotoRecord } from '../../../api/photos';
import type { t } from '../../../i18n';
import type { PhotoSource } from '../../../utils/pickImage';
import type { PendingRemoval } from './photoGridModel';
import type { ReplaceApi, ReplaceOutcome } from './replacePhoto';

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

/** A removed photo, hidden until its Undo window ends. */
export interface PendingState {
  removal: PendingRemoval;
  timer: ReturnType<typeof setTimeout>;
}

export const REPLACE_MESSAGES: Record<Exclude<ReplaceOutcome['status'], 'ok'>, Parameters<typeof t>[0]> = {
  unchanged: 'editProfile.photos.error.replace',
  partial: 'editProfile.photos.error.replacePartial',
  misplaced: 'editProfile.photos.error.replaceMisplaced',
  restored: 'editProfile.photos.error.replaceRestored',
  lost: 'editProfile.photos.error.replaceLost',
};
