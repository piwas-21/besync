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
