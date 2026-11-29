import { INTENTION_CONFIG, type DatingMode } from '../../constants/intentionBadge';
import { t } from '../../i18n';

/** What we know about the viewer from public data only (never the Vault or alignment answers). */
export interface WhyMe {
  datingMode: string | null;
  verified: boolean;
  /** Ids of the prompt questions the viewer answered. */
  promptQuestionIds: readonly string[];
}

export interface WhyThem {
  datingMode: string | null;
  badges: readonly string[];
  prompts: readonly { prompt: { id: string; text: string } }[];
}

export interface WhyReason {
  key: string;
  text: string;
}

const MAX_SHARED_QUESTIONS = 2;

/**
 * "Why you two": reasons computed on the device from public profile data. An empty list means
 * the card stays hidden; there is no filler.
 */
export function whyYouTwo(me: WhyMe | null, them: WhyThem): WhyReason[] {
  if (!me) return [];
  const reasons: WhyReason[] = [];

  const config = me.datingMode ? INTENTION_CONFIG[me.datingMode as DatingMode] : undefined;
  if (config && me.datingMode === them.datingMode) {
    const label = t(`onboarding.intention.${me.datingMode as DatingMode}.label`);
    reasons.push({ key: 'intention', text: t('why.intention', { label }) });
  }

  if (me.verified && them.badges.includes('verified')) {
    reasons.push({ key: 'verified', text: t('why.verified') });
  }

  const mine = new Set(me.promptQuestionIds);
  them.prompts
    .filter((p) => mine.has(p.prompt.id))
    .slice(0, MAX_SHARED_QUESTIONS)
    .forEach((p) => reasons.push({ key: `prompt-${p.prompt.id}`, text: t('why.prompt', { question: p.prompt.text }) }));

  return reasons;
}
