import type { LikeContent } from '../../api/discover';
import { t } from '../../i18n';

/** What the person is liking: the whole profile, one photo, one prompt answer or one voice answer. */
export type LikeTarget =
  | { kind: 'profile' }
  | { kind: 'photo'; id: string; url: string; label: string }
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
