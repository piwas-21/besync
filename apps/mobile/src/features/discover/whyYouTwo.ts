import { INTENTION_CONFIG, type DatingMode } from '../../constants/intentionBadge';
import { t, type TranslationKey } from '../../i18n';
import { en } from '../../i18n/dictionary';
import { interestEmoji, interestLabel, languageLabel, lookingForLabel, optionLabel } from '../profileDetails/labels';
import { PREFER_NOT_TO_SAY, type PublicProfileDetails } from '../profileDetails/types';

/**
 * What we know about the viewer from public data only (never the Vault or alignment answers).
 * Of the details only the fields "Why you two" compares are read (T-117 D1); religion, politics,
 * star sign, height, job, education and home city are never compared (D2).
 */
export interface WhyMe {
  datingMode: string | null;
  verified: boolean;
  /** Ids of the prompt questions the viewer answered. */
  promptQuestionIds: readonly string[];
  details?: PublicProfileDetails;
}

export interface WhyThem {
  datingMode: string | null;
  badges: readonly string[];
  prompts: readonly { prompt: { id: string; text: string } }[];
  details?: PublicProfileDetails;
}

/** The strongest shared item, shown as one chip on the story hero (D4). */
export interface SharedChip {
  /** Decorative: never part of the accessible label. */
  emoji: string | null;
  label: string;
  accessibilityLabel: string;
}

export interface WhyReason {
  key: string;
  text: string;
  /** Set on the interests, family plans and languages reasons; see {@link pickSharedChip}. */
  chip?: SharedChip;
}

const MAX_REASONS = 5;
const MAX_SHARED_QUESTIONS = 2;
const MAX_SHARED_INTERESTS = 3;
const MAX_SHARED_LOOKING_FOR = 2;
const MAX_SHARED_LANGUAGES = 2;

const known = (key: string): boolean => Object.prototype.hasOwnProperty.call(en, key);

const usable = (value: string | null | undefined): value is string =>
  typeof value === 'string' && value !== '' && value !== PREFER_NOT_TO_SAY;

/** Same single-choice value on both sides, known to this build, and not "prefer not to say". */
function sharedEnum(
  field: 'kidsWants' | 'smoking',
  mine?: PublicProfileDetails,
  theirs?: PublicProfileDetails,
): string | null {
  const value = mine?.[field];
  if (!usable(value) || value !== theirs?.[field] || !known(`profileOptions.${field}.${value}`)) return null;
  return value;
}

/** Keys on both sides this build knows (so they have a real label), in the viewer's order, capped. */
function sharedKeys(
  mine: readonly string[] | undefined,
  theirs: readonly string[] | undefined,
  dictionaryKey: (key: string) => string,
  max: number,
  normalize: (key: string) => string = (key) => key,
): string[] {
  const other = new Set((theirs ?? []).map(normalize));
  const out: string[] = [];
  for (const raw of mine ?? []) {
    const key = normalize(raw);
    if (usable(key) && other.has(key) && known(dictionaryKey(key)) && !out.includes(key)) out.push(key);
    if (out.length === max) break;
  }
  return out;
}

function joinList(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? '';
  return t('why.listAnd', { head: items.slice(0, -1).join(', '), last: items[items.length - 1] });
}

function detailReasons(mine?: PublicProfileDetails, theirs?: PublicProfileDetails): WhyReason[] {
  const out: WhyReason[] = [];

  const kids = sharedEnum('kidsWants', mine, theirs);
  if (kids) {
    const label = optionLabel('kidsWants', kids);
    out.push({
      key: 'familyPlans',
      text: t('why.familyPlans', { label }),
      chip: {
        emoji: null,
        // Over the photo a bare "Wants kids" reads as a fact about them only: say it is shared.
        label: t('why.chip.familyPlans.label', { label }),
        accessibilityLabel: t('why.chip.familyPlans', { label }),
      },
    });
  }

  const interests = sharedKeys(
    mine?.interests,
    theirs?.interests,
    (k) => `profileOptions.interest.${k}`,
    MAX_SHARED_INTERESTS,
    (k) => k.toLowerCase(),
  );
  if (interests.length > 0) {
    const label = interestLabel(interests[0]);
    out.push({
      key: 'interests',
      text: t('why.interests', { items: joinList(interests.map(interestLabel)) }),
      chip: { emoji: interestEmoji(interests[0]), label, accessibilityLabel: t('why.chip.interest', { label }) },
    });
  }

  const values = sharedKeys(
    mine?.lookingFor,
    theirs?.lookingFor,
    (k) => `profileOptions.lookingFor.${k}`,
    MAX_SHARED_LOOKING_FOR,
  );
  if (values.length > 0) {
    out.push({ key: 'lookingFor', text: t('why.lookingFor', { items: joinList(values.map(lookingForLabel)) }) });
  }

  const languages = sharedKeys(
    mine?.languages,
    theirs?.languages,
    (k) => `profileOptions.language.${k}`,
    MAX_SHARED_LANGUAGES,
    (k) => k.toLowerCase(),
  );
  if (languages.length > 0) {
    const label = languageLabel(languages[0]);
    out.push({
      key: 'languages',
      text: t('why.languages', { items: joinList(languages.map(languageLabel)) }),
      chip: { emoji: null, label, accessibilityLabel: t('why.chip.language', { label }) },
    });
  }

  const smoking = sharedEnum('smoking', mine, theirs);
  const smokingKey = `why.smoking.${smoking}`;
  if (smoking && known(smokingKey)) out.push({ key: 'smoking', text: t(smokingKey as TranslationKey) });

  return out;
}

/**
 * "Why you two": reasons computed on the device from public profile data, in the T-117 D3 order
 * (intention, family plans, interests, looking for, languages, smoking, verified, shared prompts)
 * and capped at five. An empty list means the card stays hidden; there is no filler.
 */
export function whyYouTwo(me: WhyMe | null, them: WhyThem): WhyReason[] {
  if (!me) return [];
  const reasons: WhyReason[] = [];

  const config = me.datingMode ? INTENTION_CONFIG[me.datingMode as DatingMode] : undefined;
  if (config && me.datingMode === them.datingMode) {
    const label = t(`onboarding.intention.${me.datingMode as DatingMode}.label`);
    reasons.push({ key: 'intention', text: t('why.intention', { label }) });
  }

  reasons.push(...detailReasons(me.details, them.details));

  if (me.verified && them.badges.includes('verified')) {
    reasons.push({ key: 'verified', text: t('why.verified') });
  }

  const mine = new Set(me.promptQuestionIds);
  them.prompts
    .filter((p) => mine.has(p.prompt.id))
    .slice(0, MAX_SHARED_QUESTIONS)
    .forEach((p) => reasons.push({ key: `prompt-${p.prompt.id}`, text: t('why.prompt', { question: p.prompt.text }) }));

  return reasons.slice(0, MAX_REASONS);
}

/** Chip priority (D4): shared interest, else family plans, else shared language; null when none. */
export function pickSharedChip(reasons: readonly WhyReason[]): SharedChip | null {
  for (const key of ['interests', 'familyPlans', 'languages']) {
    const chip = reasons.find((r) => r.key === key)?.chip;
    if (chip) return chip;
  }
  return null;
}
