import { GENERIC_PHRASES } from './promptWords';
import { codePointLength, containsPhrase, foldText, sanitizeText, tokenize } from './normalize';

/**
 * Private writing tips (T-219): what a person can ask for on a prompt answer or their bio.
 * Everything runs on the device, on request only. The text is read, never changed and never
 * returned: the result is a short list of tip kinds, at most {@link MAX_TIPS}, and the screen
 * turns each kind into a sentence (EN and NL).
 */
export type WritingTipKind = 'allCaps' | 'generic' | 'tooShort' | 'noDetail';
export type WritingTextKind = 'prompt' | 'bio';

export const MAX_TIPS = 2;

/** Under this many characters the text counts as "too short". */
const SHORT_BELOW: Record<WritingTextKind, number> = { prompt: 40, bio: 60 };
/** A generic phrase only matters in a text this short; longer text has room for more. */
const GENERIC_BELOW = 80;
/** From this many words a text has said enough for "no specific detail" not to apply. */
const DETAILED_WORDS = 25;
/** All capitals: at least this many letters, and nearly all of them upper case. */
const CAPS_MIN_LETTERS = 8;
const CAPS_RATIO = 0.8;

const GENERIC_TOKENS: readonly (readonly string[])[] = GENERIC_PHRASES.map((p) => tokenize(foldText(p)));

function isAllCaps(text: string): boolean {
  const letters = Array.from(text).filter((ch) => ch.toLowerCase() !== ch.toUpperCase());
  if (letters.length < CAPS_MIN_LETTERS) return false;
  const upper = letters.filter((ch) => ch === ch.toUpperCase()).length;
  return upper / letters.length >= CAPS_RATIO;
}

function hasGenericPhrase(text: string): boolean {
  const tokens = tokenize(foldText(text));
  return GENERIC_TOKENS.some((phrase) => containsPhrase(tokens, phrase));
}

/** A number, a quoted bit, or a name in the middle of a sentence (a capital that does not start one). */
function hasSpecificDetail(text: string): boolean {
  if (/\d/u.test(text)) return true;
  if (/["“”«»]/u.test(text)) return true;
  const words = text.split(/\s+/u).filter((word) => word.length > 0);
  if (words.length >= DETAILED_WORDS) return true;
  return words.some((word, index) => {
    if (index === 0) return false;
    const previous = words[index - 1]!;
    if (/[.!?…]$/u.test(previous)) return false;
    // "I" and Dutch "Ik" are capitals of grammar, not of a name.
    if (word === 'I' || /^I['’]/u.test(word)) return false;
    return /^\p{Lu}\p{Ll}/u.test(word);
  });
}

/**
 * The tips for a text, most useful first, at most two. Empty text has none (the screen asks for a
 * few words first); a text with nothing to improve has none either.
 */
export function getWritingTips(text: string, kind: WritingTextKind): WritingTipKind[] {
  const clean = sanitizeText(text);
  if (clean.length === 0) return [];
  const length = codePointLength(clean);
  const tips: WritingTipKind[] = [];

  if (isAllCaps(clean)) tips.push('allCaps');
  if (length < GENERIC_BELOW && hasGenericPhrase(clean)) tips.push('generic');
  if (length < SHORT_BELOW[kind]) tips.push('tooShort');
  else if (!hasSpecificDetail(clean)) tips.push('noDetail');

  return tips.slice(0, MAX_TIPS);
}
