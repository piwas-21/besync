/**
 * What a received like was about, in words: my photo, one of my prompt answers, my voice answer,
 * or the profile as a whole. The like's target id points at MY photo or prompt answer, so it is
 * resolved through my own profile (null while that is not loaded).
 */

import type { LikeListTarget } from '../../api/discover';
import type { Profile } from '../../api/profile';
import { t } from '../../i18n';

export interface LikedWhat {
  text: string;
  /** My photo that was liked, when it is still on my profile. */
  photoUrl: string | null;
}

export function describeLikedWhat(target: LikeListTarget | null, me: Profile | null): LikedWhat {
  if (!target) return { text: t('likes.target.profile'), photoUrl: null };
  switch (target.type) {
    case 'photo': {
      const photo = me?.photos.find((p) => p.id === target.id);
      return { text: t('likes.target.photo'), photoUrl: photo?.url ?? null };
    }
    case 'prompt': {
      const answer = me?.prompts?.find((p) => p.id === target.id);
      return {
        text: answer ? t('likes.target.prompt', { question: answer.prompt.text }) : t('likes.target.promptUnknown'),
        photoUrl: null,
      };
    }
    case 'voice':
      return { text: t('likes.target.voice'), photoUrl: null };
    default:
      return { text: t('likes.target.profile'), photoUrl: null };
  }
}

/** The liked item as the one-at-a-time view shows it: a header, and the item itself when known. */
export type LikedItem =
  | { kind: 'photo'; header: string; photoUrl: string | null }
  | { kind: 'prompt'; header: string; question: string | null; answer: string | null }
  | { kind: 'voice'; header: string }
  | { kind: 'profile'; header: string };

export function describeLikedItem(target: LikeListTarget | null, me: Profile | null): LikedItem {
  if (!target) return { kind: 'profile', header: t('likes.item.profile') };
  switch (target.type) {
    case 'photo':
      return {
        kind: 'photo',
        header: t('likes.item.photo'),
        photoUrl: me?.photos.find((p) => p.id === target.id)?.url ?? null,
      };
    case 'prompt': {
      const answer = me?.prompts?.find((p) => p.id === target.id);
      return {
        kind: 'prompt',
        header: t('likes.item.prompt'),
        question: answer?.prompt.text ?? null,
        answer: answer?.answer ?? null,
      };
    }
    case 'voice':
      return { kind: 'voice', header: t('likes.item.voice') };
    default:
      return { kind: 'profile', header: t('likes.item.profile') };
  }
}
