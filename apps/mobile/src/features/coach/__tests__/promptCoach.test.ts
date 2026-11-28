import { getPromptTip } from '../promptCoach';
import { getCoachMessage } from '../messages';
import type { CoachLocale, PromptTipKind } from '../types';

const LONG_TEXT = 'a'.repeat(151);
const GOOD_TEXT = 'I once cycled to the coast at sunrise just to eat a warm stroopwafel.';

describe('getPromptTip', () => {
  const cases: ReadonlyArray<readonly [string, string, PromptTipKind]> = [
    ['empty string', '', 'empty'],
    ['whitespace only', '  \n\t ', 'empty'],
    ['over 150 code points', LONG_TEXT, 'long'],
    ['exactly 150 code points is not long', 'b'.repeat(150), 'good'],
    ['generic EN: travel', 'I love to travel', 'generic'],
    ['generic EN: good food', 'Good food and good company', 'generic'],
    ['generic EN: adventure', 'Always up for an adventure', 'generic'],
    ['generic EN: netflix', 'Netflix and a blanket', 'generic'],
    ['generic EN: laugh', 'I laugh a lot', 'generic'],
    ['generic EN: chill', 'Just chill', 'generic'],
    ['generic EN: work hard play hard', 'Work hard, play hard!', 'generic'],
    ['generic NL: reizen', 'Ik hou van reizen', 'generic'],
    ['generic NL: lekker eten', 'Lekker eten en wijn', 'generic'],
    ['generic NL: avontuur', 'Op zoek naar avontuur', 'generic'],
    ['generic NL: gezelligheid', 'Gezelligheid boven alles', 'generic'],
    ['generic NL: chillen', 'Gewoon chillen', 'generic'],
    ['generic is case-insensitive', 'TRAVEL', 'generic'],
    ['generic is diacritics-insensitive', 'Gezéllighéid', 'generic'],
    ['generic with emoji', 'Travel ✈️🌍', 'generic'],
    ['whole word only: traveler is not generic', 'A traveler of rivers', 'short'],
    ['whole word only: travelogue', 'Travelogue', 'short'],
    ['short, not generic', 'I bake bread', 'short'],
    ['generic phrase in a 60+ char answer is good', `${GOOD_TEXT} Also travel.`, 'good'],
    ['39 code points is short', 'c'.repeat(39), 'short'],
    ['40 code points is good', 'c'.repeat(40), 'good'],
    ['good', GOOD_TEXT, 'good'],
  ];

  it.each(cases)('%s', (_name, input, kind) => {
    for (const locale of ['en', 'nl'] as const) {
      const tip = getPromptTip(input, locale);
      expect(tip.kind).toBe(kind);
      expect(tip.messageKey).toBe(`coach.prompt.${kind}`);
    }
  });

  it('counts emoji as one code point each', () => {
    // 39 emoji = 78 UTF-16 units but 39 code points -> short
    expect(getPromptTip('😀'.repeat(39), 'en').kind).toBe('short');
    // 151 emoji -> long
    expect(getPromptTip('😀'.repeat(151), 'en').kind).toBe('long');
  });

  it('treats zero-width-only input as empty', () => {
    expect(getPromptTip('​‍﻿', 'en').kind).toBe('empty');
  });

  it('counts a decomposed e-acute as one character', () => {
    // 39 decomposed é = 78 code points raw, 39 after NFC -> short
    expect(getPromptTip('é'.repeat(39), 'en').kind).toBe('short');
  });

  it('handles 5000 characters', () => {
    expect(getPromptTip('x'.repeat(5000), 'en').kind).toBe('long');
    expect(getPromptTip('travel '.repeat(715), 'nl').kind).toBe('long');
  });

  it('is pure: same input same output, input not mutated', () => {
    const input = 'I love to travel';
    const frozen = Object.freeze([input]);
    const first = getPromptTip(frozen[0], 'en');
    const second = getPromptTip(frozen[0], 'en');
    expect(first).toEqual(second);
    expect(frozen[0]).toBe('I love to travel');
  });

  it('never returns user text', () => {
    const tip = getPromptTip('secret detail travel', 'en');
    expect(JSON.stringify(tip)).not.toContain('secret');
  });
});

describe('prompt messages', () => {
  const kinds: readonly PromptTipKind[] = ['empty', 'generic', 'short', 'good', 'long'];
  const locales: readonly CoachLocale[] = ['en', 'nl'];

  it.each(kinds.flatMap((k) => locales.map((l) => [k, l] as const)))(
    'has a %s message in %s',
    (kind, locale) => {
      const key = `coach.prompt.${kind}`;
      const text = getCoachMessage(key, locale);
      expect(text).not.toBe(key);
      expect(text.length).toBeGreaterThan(0);
    },
  );

  it('has kindness messages in both locales', () => {
    for (const reason of ['insult', 'dismissive', 'pressure']) {
      for (const locale of locales) {
        const key = `coach.kindness.${reason}`;
        expect(getCoachMessage(key, locale)).not.toBe(key);
      }
    }
  });

  it('falls back to the key when unknown', () => {
    expect(getCoachMessage('coach.unknown', 'en')).toBe('coach.unknown');
  });
});
