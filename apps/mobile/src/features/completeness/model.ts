/**
 * Profile completeness (T-116): the server computes the score; this is the pure logic around it.
 * Which item to nudge about, how long a dismissal lasts, where each item is edited.
 */
import type { CompletenessData, CompletenessItem, CompletenessKey } from '../../api/profile';
import type { TranslationKey } from '../../i18n';
import type { DetailsSectionKey } from '../profileDetails/edit/sections';

/** "Not now" hides one item's nudge for this long. */
export const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

/** What the nudge says, by item. Only key fields may nudge (server `keyField`). */
export const NUDGE_COPY: Partial<Record<CompletenessKey, TranslationKey>> = {
  familyPlans: 'completeness.nudge.familyPlans',
  interests: 'completeness.nudge.interests',
  lookingFor: 'completeness.nudge.lookingFor',
  languages: 'completeness.nudge.languages',
};

export type Dismissals = Readonly<Partial<Record<CompletenessKey, number>>>;

export const isDismissed = (dismissals: Dismissals, key: CompletenessKey, now: number): boolean => {
  const at = dismissals[key];
  if (typeof at !== 'number' || !Number.isFinite(at)) return false;
  // A timestamp in the future (clock change) counts as not dismissed.
  return at <= now && now - at < DISMISS_MS;
};

/** The first missing key field in the server's order that is not dismissed, or null. */
export function pickNudgeItem(
  completeness: CompletenessData | null | undefined,
  dismissals: Dismissals,
  now: number,
): CompletenessItem | null {
  if (!completeness) return null;
  const item = completeness.items.find((i) => i.keyField && !i.done && !isDismissed(dismissals, i.key, now));
  return item && NUDGE_COPY[item.key] ? item : null;
}

export type EditTarget =
  | { screen: 'EditProfile'; params: { mode: 'edit' } }
  | { screen: 'EditPrompts'; params?: undefined }
  | { screen: 'DetailsEdit'; params: { section: DetailsSectionKey } };

/** The section of the details screen where each details item is edited (T-160). */
const DETAILS_SECTION: Readonly<Record<Exclude<CompletenessKey, 'photos' | 'bio' | 'prompts'>, DetailsSectionKey>> = {
  height: 'basics',
  job: 'basics',
  education: 'basics',
  lifestyle: 'lifestyle',
  familyPlans: 'family',
  interests: 'about',
  languages: 'about',
  lookingFor: 'about',
};

/** The existing edit screen for an item (photos and bio live on EditProfile). */
export function editTargetFor(key: CompletenessKey): EditTarget {
  switch (key) {
    case 'photos':
    case 'bio':
      return { screen: 'EditProfile', params: { mode: 'edit' } };
    case 'prompts':
      return { screen: 'EditPrompts' };
    default:
      return { screen: 'DetailsEdit', params: { section: DETAILS_SECTION[key] } };
  }
}

export const itemLabelKey = (key: CompletenessKey): TranslationKey =>
  `completeness.item.${key}` as TranslationKey;
export const itemHintKey = (key: CompletenessKey): TranslationKey =>
  `completeness.item.${key}.hint` as TranslationKey;

/** Score as a whole percent within 0..100, so a bad server value cannot break the ring. */
export const percentOf = (completeness: CompletenessData): number =>
  Math.min(100, Math.max(0, Math.round(completeness.score)));
