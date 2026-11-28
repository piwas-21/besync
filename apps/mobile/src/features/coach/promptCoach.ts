import { GENERIC_PHRASES } from './promptWords';
import { codePointLength, containsPhrase, foldText, sanitizeText, tokenize } from './normalize';
import type { CoachLocale, PromptTip, PromptTipKind } from './types';

const LONG_ABOVE = 150;
const GENERIC_BELOW = 60;
const SHORT_BELOW = 40;

const GENERIC_TOKENS: readonly (readonly string[])[] = GENERIC_PHRASES.map((p) =>
  tokenize(foldText(p)),
);

function tip(kind: PromptTipKind): PromptTip {
  return { kind, messageKey: `coach.prompt.${kind}` };
}

function hasGenericPhrase(answer: string): boolean {
  const tokens = tokenize(foldText(answer));
  return GENERIC_TOKENS.some((phrase) => containsPhrase(tokens, phrase));
}

/**
 * Coaching tip for a prompt answer. Returns a message key only; the user's text
 * is never returned or rewritten. The generic lists cover EN and NL regardless
 * of `locale` (people mix languages); `locale` selects the text via messages.ts.
 */
export function getPromptTip(answer: string, _locale: CoachLocale): PromptTip {
  const trimmed = sanitizeText(answer);
  if (trimmed.length === 0) return tip('empty');
  const length = codePointLength(trimmed);
  if (length > LONG_ABOVE) return tip('long');
  if (length < GENERIC_BELOW && hasGenericPhrase(trimmed)) return tip('generic');
  if (length < SHORT_BELOW) return tip('short');
  return tip('good');
}
