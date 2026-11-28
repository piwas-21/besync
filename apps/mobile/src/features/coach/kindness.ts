import {
  DISMISSIVE_PHRASES,
  INSULT_WORDS,
  NEGATION_WORDS,
  PRESSURE_PHRASES,
  TARGET_WORDS,
} from './kindnessWords';
import { containsPhrase, deobfuscateToken, foldText, tokenize } from './normalize';
import type { CoachLocale, KindnessResult } from './types';

const DISMISSIVE_MAX_TOKENS = 5;
const TARGET_WINDOW = 3;

function prepWord(word: string): string {
  return deobfuscateToken(foldText(word));
}

function prepPhrase(phrase: string): readonly string[] {
  return tokenize(foldText(phrase)).map(deobfuscateToken);
}

const INSULTS = new Set(INSULT_WORDS.map(prepWord));
const TARGETS = new Set(TARGET_WORDS.map(prepWord));
const NEGATIONS = new Set(NEGATION_WORDS.map(prepWord));
const DISMISSIVE = DISMISSIVE_PHRASES.map(prepPhrase);
const PRESSURE = PRESSURE_PHRASES.map(prepPhrase);

/** An insult right after "you"/"je" (with no negation between), or a lone insult. */
function hasInsult(tokens: readonly string[]): boolean {
  if (tokens.length === 1 && INSULTS.has(tokens[0])) return true;
  return tokens.some((token, i) => {
    if (!TARGETS.has(token)) return false;
    for (const next of tokens.slice(i + 1, i + 1 + TARGET_WINDOW)) {
      if (NEGATIONS.has(next)) return false;
      if (INSULTS.has(next)) return true;
    }
    return false;
  });
}

function hasPhrase(tokens: readonly string[], phrases: readonly (readonly string[])[]): boolean {
  return phrases.some((phrase) => containsPhrase(tokens, phrase));
}

/**
 * On-device kindness check. Never blocks sending: the UI only shows "Are you sure?".
 * The text is not stored or sent anywhere. `locale` selects UI text elsewhere; both
 * word lists always apply.
 */
export function checkKindness(text: string, _locale: CoachLocale): KindnessResult {
  const tokens = tokenize(foldText(text)).map(deobfuscateToken);
  if (hasPhrase(tokens, PRESSURE)) return { nudge: true, reason: 'pressure' };
  if (hasInsult(tokens)) return { nudge: true, reason: 'insult' };
  if (tokens.length <= DISMISSIVE_MAX_TOKENS && hasPhrase(tokens, DISMISSIVE)) {
    return { nudge: true, reason: 'dismissive' };
  }
  return { nudge: false };
}
