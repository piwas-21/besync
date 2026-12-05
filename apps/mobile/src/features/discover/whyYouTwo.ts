import { INTENTION_CONFIG, type DatingMode } from '../../constants/intentionBadge';
import { t } from '../../i18n';
import type { PublicProfileDetails } from '../profileDetails/types';
import { detailReasons } from './whyDetailReasons';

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
const MAX_STRIP_CHIPS = 3;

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
  picked.sort((a, b) => a.order - b.order);
  return picked.map((p) => p.chip);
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
