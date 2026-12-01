import type { LikeContent } from '../../api/discover';
import type { SyncSignalItem } from '../../api/syncSignal';
import { t } from '../../i18n';

/** What the person is liking: the whole profile, one photo, one prompt answer or one voice answer. */
export type LikeTarget =
  | { kind: 'profile' }
  | { kind: 'photo'; id: string; url: string; label: string; /** 1-based position among their photos. */ position?: number }
  | { kind: 'prompt'; id: string; question: string; answer: string }
  | { kind: 'voice'; id: string; question: string };

/** Server limit for a like note, counted in code points (an emoji is one). */
export const NOTE_MAX = 300;

export const countCodePoints = (text: string): number => Array.from(text).length;

export const limitCodePoints = (text: string, max: number = NOTE_MAX): string => {
  const points = Array.from(text);
  return points.length <= max ? text : points.slice(0, max).join('');
};

/** True when both point at the same thing: the profile itself, or the same photo, prompt or voice answer. */
export function sameLikeTarget(a: LikeTarget, b: LikeTarget): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind === 'profile' || (b.kind !== 'profile' && a.id === b.id);
}

export function targetContent(target: LikeTarget): Pick<LikeContent, 'targetType' | 'targetId'> {
  if (target.kind === 'profile') return {};
  return { targetType: target.kind, targetId: target.id };
}

/**
 * The item a Sync Signal sent from the like sheet points at (T-214), or undefined for a whole
 * profile. A voice answer is a prompt answer on the server, so it goes as a prompt.
 */
export function signalItem(target: LikeTarget): SyncSignalItem | undefined {
  if (target.kind === 'profile') return undefined;
  return { targetType: target.kind === 'photo' ? 'photo' : 'prompt', targetId: target.id };
}

const OPENER_QUESTION_MAX = 60;

const shorten = (text: string, max: number): string => {
  const points = Array.from(text.trim());
  return points.length <= max ? points.join('') : `${points.slice(0, max - 1).join('').trimEnd()}…`;
};

/**
 * One suggested opener, built on this device from the liked item (the prompt's question, or the
 * photo's position). Never AI and never sent anywhere until the person sends it as their note.
 */
export function buildOpener(target: LikeTarget, name: string): string {
  switch (target.kind) {
    case 'photo':
      return target.position
        ? t('discover.like.opener.photo', { position: target.position })
        : t('discover.like.opener.photoPlain');
    case 'prompt':
      return t('discover.like.opener.prompt', { question: shorten(target.question, OPENER_QUESTION_MAX) });
    case 'voice':
      return t('discover.like.opener.voice', { question: shorten(target.question, OPENER_QUESTION_MAX) });
    default:
      return t('discover.like.opener.profile', { name });
  }
}

/** Sheet title, in plain words. */
export function likeSheetTitle(target: LikeTarget, name: string): string {
  switch (target.kind) {
    case 'photo':
      return t('discover.like.title.photo', { name });
    case 'prompt':
      return t('discover.like.title.prompt', { name });
    case 'voice':
      return t('discover.like.title.voice', { name });
    default:
      return t('discover.like.title.profile', { name });
  }
}
