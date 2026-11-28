import {
  COPULA_WORDS,
  COPULA_TARGET_WORDS,
  DIRECT_TARGET_WORDS,
  DISMISSIVE_PHRASES,
  FILLER_WORDS,
  INSULT_WORDS,
  NEGATION_WORDS,
  PRESSURE_PHRASES,
} from './kindnessWords';
import { containsPhrase, deobfuscateToken, foldText, tokenize } from './normalize';
import type { CoachLocale, KindnessResult } from './types';

function prepWord(word: string): string {
  return deobfuscateToken(foldText(word));
}

function prepPhrase(phrase: string): readonly string[] {
  return tokenize(foldText(phrase)).map(deobfuscateToken);
}

const toSet = (words: readonly string[]): ReadonlySet<string> => new Set(words.map(prepWord));

const INSULTS = toSet(INSULT_WORDS);
const DIRECT_TARGETS = toSet(DIRECT_TARGET_WORDS);
const COPULA_TARGETS = toSet(COPULA_TARGET_WORDS);
const COPULAS = toSet(COPULA_WORDS);
const FILLERS = toSet(FILLER_WORDS);
const NEGATIONS = toSet(NEGATION_WORDS);
const DISMISSIVE = DISMISSIVE_PHRASES.map(prepPhrase);
const PRESSURE = PRESSURE_PHRASES.map(prepPhrase);

/**
 * Insult aimed at the reader: "you idiot", "you're stupid", "you are so stupid",
 * "je bent echt lelijk" (target, optional copula and one filler, then insult),
 * or a lone insult word. "Did you see that stupid movie?" does not match.
 */
function hasInsult(tokens: readonly string[]): boolean {
  if (tokens.length === 1 && INSULTS.has(tokens[0])) return true;
  return tokens.some((token, i) => {
    if (DIRECT_TARGETS.has(token) && INSULTS.has(tokens[i + 1])) return true;
    if (!COPULA_TARGETS.has(token) || !COPULAS.has(tokens[i + 1])) return false;
    const afterCopula = i + 2;
    const insultAt = FILLERS.has(tokens[afterCopula]) ? afterCopula + 1 : afterCopula;
    return INSULTS.has(tokens[insultAt]);
  });
}

function hasPressure(tokens: readonly string[]): boolean {
  return PRESSURE.some((phrase) => containsPhrase(tokens, phrase));
}

/** Dismissive only when the message is (nearly) just the phrase and not negated. */
function hasDismissive(tokens: readonly string[]): boolean {
  return DISMISSIVE.some((phrase) => {
    if (tokens.length > phrase.length + 1 || !containsPhrase(tokens, phrase)) return false;
    const start = tokens.findIndex((_, i) => phrase.every((w, j) => tokens[i + j] === w));
    return !tokens.slice(0, start).some((t) => NEGATIONS.has(t));
  });
}

/**
 * On-device kindness check. Never blocks sending: the UI only shows "Are you sure?".
 * The text is not stored or sent anywhere. `locale` selects UI text elsewhere; both
 * word lists always apply.
 */
export function checkKindness(text: string, _locale: CoachLocale): KindnessResult {
  const tokens = tokenize(foldText(text)).map(deobfuscateToken);
  if (hasPressure(tokens)) return { nudge: true, reason: 'pressure' };
  if (hasInsult(tokens)) return { nudge: true, reason: 'insult' };
  if (hasDismissive(tokens)) return { nudge: true, reason: 'dismissive' };
  return { nudge: false };
}
