const LEET: Readonly<Record<string, string>> = { '1': 'i', '3': 'e', '0': 'o', '@': 'a' };

/** Lowercase, strip diacritics and apostrophes. Never mutates the input. */
export function foldText(text: string): string {
  return text
    .replace(/\p{Cf}/gu, '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/['’`]/g, '');
}

/** Split into letter/digit tokens; emoji and punctuation act as separators. */
export function tokenize(folded: string): readonly string[] {
  return folded.split(/[^\p{L}\p{N}@]+/u).filter((t) => t.length > 0);
}

/**
 * Leetspeak (1 3 0 @) to letters, then runs of 3+ identical letters to one.
 * Trade-off: "stupiiid" is caught, but a deliberate double ("stuupid") is not
 * collapsed; collapsing 2+ would turn Dutch "stoom" into "stom" (false positive).
 * Word lists are normalised the same way, so list entries with doubles still match.
 */
export function deobfuscateToken(token: string): string {
  const mapped = Array.from(token)
    .map((ch) => LEET[ch] ?? ch)
    .join('');
  return mapped.replace(/(\p{L})\1{2,}/gu, '$1');
}

/** Whether `phrase` (tokens) occurs as a contiguous run inside `tokens`. */
export function containsPhrase(tokens: readonly string[], phrase: readonly string[]): boolean {
  if (phrase.length === 0 || phrase.length > tokens.length) return false;
  for (let i = 0; i <= tokens.length - phrase.length; i += 1) {
    if (phrase.every((word, j) => tokens[i + j] === word)) return true;
  }
  return false;
}

/** Drop invisible format characters (zero-width etc.), NFC-normalise, then trim. */
export function sanitizeText(text: string): string {
  return text.replace(/\p{Cf}/gu, '').normalize('NFC').trim();
}

export function codePointLength(text: string): number {
  return Array.from(text).length;
}
