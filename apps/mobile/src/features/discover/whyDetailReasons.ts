/**
 * The "Why you two" reasons that come from profile details (T-117): family plans, interests, values,
 * looking for, languages and smoking, in that order. Only items both people set, that this build has
 * a label for, and never "prefer not to say". Used by `whyYouTwo`.
 */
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
import type { WhyReason } from './whyYouTwo';

const MAX_SHARED_INTERESTS = 3;
const MAX_SHARED_VALUES = 2;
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

export function detailReasons(mine?: PublicProfileDetails, theirs?: PublicProfileDetails): WhyReason[] {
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
