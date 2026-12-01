import { INTENTION_CONFIG, type DatingMode } from '../../constants/intentionBadge';
import { t, type TranslationKey } from '../../i18n';
import { en } from '../../i18n/dictionary';
import {
  interestEmoji,
  interestLabel,
  languageLabel,
  lookingForLabel,
  optionLabel,
  valueEmoji,
  valueLabel,
} from '../profileDetails/labels';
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

/** One shared item for the "You both…" strip. The label reads on its own: chips are read as text. */
export interface SharedChip {
  key: string;
  /** Decorative: never part of the accessible label. */
  emoji: string | null;
  label: string;
}

export interface WhyReason {
  key: string;
  text: string;
  /** The items behind this reason, for the strip under the hero; see {@link sharedStrip}. */
  chips?: readonly SharedChip[];
}

const MAX_REASONS = 5;
const MAX_SHARED_INTERESTS = 3;
const MAX_SHARED_VALUES = 2;
const MAX_STRIP_CHIPS = 3;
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
      chips: [{ key: `familyPlans-${kids}`, emoji: null, label }],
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
    out.push({
      key: 'interests',
      text: t('why.interests', { items: joinList(interests.map(interestLabel)) }),
      chips: interests.map((k) => ({ key: `interest-${k}`, emoji: interestEmoji(k), label: interestLabel(k) })),
    });
  }

  // Qualities I value are a personality trait; causes are left out on purpose (equality, LGBTQ+
  // rights and refugees can read as a political opinion or an orientation, art. 9).
  const values = sharedKeys(
    mine?.values,
    theirs?.values,
    (k) => `profileOptions.value.${k}`,
    MAX_SHARED_VALUES,
    (k) => k.toLowerCase(),
  );
  if (values.length > 0) {
    out.push({
      key: 'values',
      text: t('why.values', { items: joinList(values.map(valueLabel)) }),
      chips: values.map((k) => ({ key: `value-${k}`, emoji: valueEmoji(k), label: valueLabel(k) })),
    });
  }

  const looking = sharedKeys(
    mine?.lookingFor,
    theirs?.lookingFor,
    (k) => `profileOptions.lookingFor.${k}`,
    MAX_SHARED_LOOKING_FOR,
  );
  if (looking.length > 0) {
    out.push({
      key: 'lookingFor',
      text: t('why.lookingFor', { items: joinList(looking.map(lookingForLabel)) }),
      chips: looking.map((k) => ({ key: `lookingFor-${k}`, emoji: null, label: lookingForLabel(k) })),
    });
  }

  const languages = sharedKeys(
    mine?.languages,
    theirs?.languages,
    (k) => `profileOptions.language.${k}`,
    MAX_SHARED_LANGUAGES,
    (k) => k.toLowerCase(),
  );
  if (languages.length > 0) {
    out.push({
      key: 'languages',
      text: t('why.languages', { items: joinList(languages.map(languageLabel)) }),
      chips: languages.map((k) => ({ key: `language-${k}`, emoji: null, label: languageLabel(k) })),
    });
  }

  const smoking = sharedEnum('smoking', mine, theirs);
  const smokingKey = `why.smoking.${smoking}`;
  if (smoking && known(smokingKey)) {
    out.push({
      key: 'smoking',
      text: t(smokingKey as TranslationKey),
      chips: [{ key: `smoking-${smoking}`, emoji: null, label: optionLabel('smoking', smoking) }],
    });
  }

  return out;
}

/**
 * "Why you two": reasons computed on the device from public profile data, in this order:
 * intention, family plans, interests, values, looking for, languages, smoking, verified. Capped at
 * five. Having answered the same prompt question is not a shared trait, so it only shows as a
 * last resort, alone, when nothing stronger is shared. An empty list means the card stays hidden.
 */
export function whyYouTwo(me: WhyMe | null, them: WhyThem): WhyReason[] {
  if (!me) return [];
  const reasons: WhyReason[] = [];

  const config = me.datingMode ? INTENTION_CONFIG[me.datingMode as DatingMode] : undefined;
  if (config && me.datingMode === them.datingMode) {
    const label = t(`onboarding.intention.${me.datingMode as DatingMode}.label`);
    reasons.push({
      key: 'intention',
      text: t('why.intention', { label }),
      chips: [{ key: `intention-${me.datingMode}`, emoji: null, label }],
    });
  }

  reasons.push(...detailReasons(me.details, them.details));

  if (me.verified && them.badges.includes('verified')) {
    reasons.push({ key: 'verified', text: t('why.verified') });
  }

  if (reasons.length === 0) {
    const mine = new Set(me.promptQuestionIds);
    const shared = them.prompts.find((p) => mine.has(p.prompt.id));
    if (shared) reasons.push({ key: `prompt-${shared.prompt.id}`, text: t('why.prompt', { question: shared.prompt.text }) });
  }

  return reasons.slice(0, MAX_REASONS);
}

/**
 * Up to `max` shared items, in reason order. Every reason gets its first chip before any gets a
 * second, so three shared interests do not push out family plans.
 */
export function sharedStrip(reasons: readonly WhyReason[], max: number = MAX_STRIP_CHIPS): SharedChip[] {
  const taken = new Set<string>();
  const labels = new Set<string>();
  const picked: { order: number; chip: SharedChip }[] = [];
  const maxDepth = Math.max(0, ...reasons.map((r) => r.chips?.length ?? 0));
  for (let depth = 0; depth < maxDepth && picked.length < max; depth += 1) {
    reasons.forEach((reason, index) => {
      const chip = reason.chips?.[depth];
      // The same word can be a quality and something you look for (Kindness): show it once.
      if (!chip || picked.length >= max || taken.has(chip.key) || labels.has(chip.label)) return;
      taken.add(chip.key);
      labels.add(chip.label);
      picked.push({ order: index * 10 + depth, chip });
    });
  }
  return picked.sort((a, b) => a.order - b.order).map((p) => p.chip);
}

/** The reasons whose items read on their own as a chip ("Hiking", "Kindness"); the rest need a sentence. */
const CHIP_REASON_KEYS: ReadonlySet<string> = new Set(['interests', 'values', 'lookingFor', 'languages']);
const MAX_YOU_TWO_CHIPS = 4;

/** What the single "You two" card shows: shared items as chips on top, sentences below. */
export interface YouTwo {
  chips: SharedChip[];
  lines: WhyReason[];
}

/**
 * Merges "You both…" and "Why you two" into one card without saying anything twice:
 * - the intention is left out when the hero already shows it as a badge;
 * - a reason is either chips (interests, values, looking for, languages) or one sentence (family plans,
 *   smoking, verified, a shared prompt), never both, so no sentence repeats a chip.
 * Both lists empty means the card is not shown.
 */
export function youTwo(reasons: readonly WhyReason[], heroShowsIntention: boolean): YouTwo {
  const kept = reasons.filter((reason) => !(heroShowsIntention && reason.key === 'intention'));
  const chipReasons = kept.filter((reason) => CHIP_REASON_KEYS.has(reason.key));
  return {
    chips: sharedStrip(chipReasons, MAX_YOU_TWO_CHIPS),
    lines: kept.filter((reason) => !CHIP_REASON_KEYS.has(reason.key)),
  };
}
