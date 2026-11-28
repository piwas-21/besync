import type { LikeContent } from '../../api/discover';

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

export function targetContent(target: LikeTarget): Pick<LikeContent, 'targetType' | 'targetId'> {
  if (target.kind === 'profile') return {};
  return { targetType: target.kind, targetId: target.id };
}

/** Sheet title, in plain words. */
export function likeSheetTitle(target: LikeTarget, name: string): string {
  switch (target.kind) {
    case 'photo':
      return `Like ${name}'s photo`;
    case 'prompt':
      return `Reply to ${name}`;
    case 'voice':
      return `Reply to ${name}'s voice answer`;
    default:
      return `Like ${name}`;
  }
}
