import { INTENTION_CONFIG, type DatingMode } from '../../constants/intentionBadge';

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
    reasons.push({ key: 'intention', text: `You're both looking for: ${config.label}` });
  }

  if (me.verified && them.badges.includes('verified')) {
    reasons.push({ key: 'verified', text: "You're both verified" });
  }

  const mine = new Set(me.promptQuestionIds);
  them.prompts
    .filter((p) => mine.has(p.prompt.id))
    .slice(0, MAX_SHARED_QUESTIONS)
    .forEach((p) => reasons.push({ key: `prompt-${p.prompt.id}`, text: `You both answered "${p.prompt.text}"` }));

  return reasons;
}
