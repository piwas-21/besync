import { youTwo, whyYouTwo, type WhyMe, type WhyThem } from '../whyYouTwo';
import type { PublicProfileDetails } from '../../profileDetails/types';

const me = (details: PublicProfileDetails, over: Partial<WhyMe> = {}): WhyMe => ({
  datingMode: 'LONG_TERM',
  verified: false,
  promptQuestionIds: [],
  details,
  ...over,
});
const them = (details: PublicProfileDetails, over: Partial<WhyThem> = {}): WhyThem => ({
  datingMode: 'LONG_TERM',
  badges: [],
  prompts: [],
  details,
  ...over,
});
const reasonsFor = (a: PublicProfileDetails, b: PublicProfileDetails, meOver: Partial<WhyMe> = {}, themOver: Partial<WhyThem> = {}) =>
  whyYouTwo(me(a, meOver), them(b, themOver));

describe('youTwo: one card, nothing said twice', () => {
  const shared: PublicProfileDetails = {
    interests: ['hiking', 'cooking'],
    values: ['kindness'],
    lookingFor: ['kindness', 'humour'],
    languages: ['nl'],
    kidsWants: 'WANTS',
    smoking: 'NEVER',
  };

  it('leaves the intention out when the hero already shows it (and keeps it out of the chips)', () => {
    const result = youTwo(reasonsFor(shared, shared), true);
    expect(result.lines.map((l) => l.key)).not.toContain('intention');
    expect(result.chips.map((c) => c.key)).not.toContain('intention-LONG_TERM');
    expect([...result.lines.map((l) => l.text), ...result.chips.map((c) => c.label)].join(' ')).not.toMatch(/Life partner|long-term/i);
  });

  it('keeps the intention when the hero has no badge', () => {
    const result = youTwo(reasonsFor({}, {}), false);
    expect(result.lines.map((l) => l.key)).toEqual(['intention']);
  });

  it('shows interests, values and looking for as chips (four at most; the reasons are capped at five), family plans as a sentence (smoking falls past the five-reason cap)', () => {
    const result = youTwo(reasonsFor(shared, shared), true);
    expect(result.chips.map((c) => c.label)).toEqual(['Hiking', 'Cooking', 'Kindness', 'Humour']);
    expect(result.lines.map((l) => l.key)).toEqual(['familyPlans']);
  });

  it('never has a sentence that repeats a chip', () => {
    const cases: PublicProfileDetails[] = [
      shared,
      { interests: ['hiking'], kidsWants: 'WANTS' },
      { languages: ['nl', 'en'], smoking: 'NEVER' },
      { values: ['kindness'], lookingFor: ['kindness'] },
    ];
    for (const details of cases) {
      for (const hero of [true, false]) {
        const result = youTwo(reasonsFor(details, details, {}, {}), hero);
        for (const chip of result.chips) {
          for (const line of result.lines) expect(line.text).not.toContain(chip.label);
        }
      }
    }
  });

  it('shows a word that is both a quality and something they look for once', () => {
    const result = youTwo(reasonsFor({ values: ['kindness'], lookingFor: ['kindness'] }, { values: ['kindness'], lookingFor: ['kindness'] }), true);
    expect(result.chips.filter((c) => c.label === 'Kindness')).toHaveLength(1);
  });

  it('adds both verified as a sentence', () => {
    const result = youTwo(
      reasonsFor({}, {}, { verified: true }, { badges: ['verified'] }),
      true,
    );
    expect(result.lines.map((l) => l.key)).toEqual(['verified']);
    expect(result.chips).toEqual([]);
  });

  it('is empty (so the card is not drawn) when only the intention is shared and the hero shows it', () => {
    expect(youTwo(reasonsFor({}, {}), true)).toEqual({ chips: [], lines: [] });
    expect(youTwo([], false)).toEqual({ chips: [], lines: [] });
  });
});
