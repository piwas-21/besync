import { parseBirthdate } from '../birthdate';
import {
  EMPTY_DRAFT,
  PREVIEW_INDEX,
  QUESTION_COUNT,
  SECTIONS,
  STEPS,
  firstIncompleteIndex,
  isStepComplete,
  sectionProgress,
  type OnboardingDraft,
} from '../model';

const answer = (text: string) => ({ promptId: `p-${text}`, text: `Q ${text}`, answer: 'An honest answer' });

const COMPLETE: OnboardingDraft = {
  displayName: 'Alex',
  birthDay: '12',
  birthMonth: '05',
  birthYear: '1992',
  gender: 'woman',
  datingMode: 'LONG_TERM',
  photoCount: 3,
  prompts: [answer('a'), answer('b'), answer('c')],
  heightCm: 172,
  homeCity: 'Utrecht',
  kidsWants: 'WANTS',
};

describe('onboarding steps', () => {
  it('has the required core in order: nine questions then the own-card preview', () => {
    expect(STEPS.map((s) => s.key)).toEqual([
      'about',
      'gender',
      'intention',
      'photos',
      'prompts',
      'height',
      'place',
      'location',
      'selfie',
      'preview',
    ]);
    expect(QUESTION_COUNT).toBe(9);
    expect(PREVIEW_INDEX).toBe(9);
    // 8-10 screens in the core, per the spec.
    expect(STEPS.length).toBeGreaterThanOrEqual(8);
    expect(STEPS.length).toBeLessThanOrEqual(10);
  });

  it('groups the steps into the five progress sections in order', () => {
    expect(SECTIONS).toEqual(['about', 'photos', 'prompts', 'basics', 'verify']);
    expect(STEPS.map((s) => s.section)).toEqual([
      'about',
      'about',
      'about',
      'photos',
      'prompts',
      'basics',
      'basics',
      'basics',
      'verify',
      'verify',
    ]);
  });

  it('only the location ask and the selfie check can be left for later', () => {
    expect(STEPS.filter((s) => !s.required).map((s) => s.key)).toEqual(['location', 'selfie', 'preview']);
  });
});

describe('required gating (isStepComplete)', () => {
  it('about needs a name of 2-30 characters and a real birthday of someone 18 or older', () => {
    expect(isStepComplete('about', EMPTY_DRAFT)).toBe(false);
    expect(isStepComplete('about', COMPLETE)).toBe(true);
    expect(isStepComplete('about', { ...COMPLETE, displayName: 'A' })).toBe(false);
    expect(isStepComplete('about', { ...COMPLETE, displayName: 'x'.repeat(31) })).toBe(false);
    expect(isStepComplete('about', { ...COMPLETE, birthYear: '' })).toBe(false);
    expect(isStepComplete('about', { ...COMPLETE, birthDay: '31', birthMonth: '02' })).toBe(false);
    expect(isStepComplete('about', { ...COMPLETE, birthYear: String(new Date().getFullYear() - 10) })).toBe(false);
  });

  it('gender and intention need an answer (and the intention one of the six keys)', () => {
    expect(isStepComplete('gender', { ...COMPLETE, gender: '' })).toBe(false);
    expect(isStepComplete('intention', { ...COMPLETE, datingMode: '' })).toBe(false);
    expect(isStepComplete('intention', { ...COMPLETE, datingMode: 'MARRIAGE' })).toBe(false);
    for (const mode of ['LONG_TERM_PARTNER', 'LONG_TERM', 'OPEN_TO_EITHER', 'SHORT_TERM', 'CASUAL', 'FIGURING_OUT']) {
      expect(isStepComplete('intention', { ...COMPLETE, datingMode: mode })).toBe(true);
    }
  });

  it('photos needs at least three', () => {
    expect(isStepComplete('photos', { ...COMPLETE, photoCount: 2 })).toBe(false);
    expect(isStepComplete('photos', { ...COMPLETE, photoCount: 3 })).toBe(true);
    expect(isStepComplete('photos', { ...COMPLETE, photoCount: 6 })).toBe(true);
  });

  it('prompts needs three answers of at least five characters', () => {
    expect(isStepComplete('prompts', { ...COMPLETE, prompts: [answer('a'), answer('b'), null] })).toBe(false);
    expect(isStepComplete('prompts', { ...COMPLETE, prompts: [answer('a'), answer('b'), { ...answer('c'), answer: 'abcd' }] })).toBe(
      false,
    );
    expect(isStepComplete('prompts', { ...COMPLETE, prompts: [answer('a'), answer('b'), { ...answer('c'), answer: '     ' }] })).toBe(
      false,
    );
    expect(isStepComplete('prompts', COMPLETE)).toBe(true);
  });

  it('height, then city and family plans, need an answer', () => {
    expect(isStepComplete('height', { ...COMPLETE, heightCm: null })).toBe(false);
    expect(isStepComplete('place', { ...COMPLETE, homeCity: ' ' })).toBe(false);
    expect(isStepComplete('place', { ...COMPLETE, kidsWants: null })).toBe(false);
    expect(isStepComplete('place', COMPLETE)).toBe(true);
  });

  it('location, selfie and the preview ask nothing that must be answered', () => {
    for (const key of ['location', 'selfie', 'preview'] as const) expect(isStepComplete(key, EMPTY_DRAFT)).toBe(true);
  });

  it('finds the first open required step, or the preview when the core is done', () => {
    expect(firstIncompleteIndex(EMPTY_DRAFT)).toBe(0);
    expect(firstIncompleteIndex({ ...COMPLETE, photoCount: 1 })).toBe(3);
    expect(firstIncompleteIndex({ ...COMPLETE, prompts: [null, null, null] })).toBe(4);
    expect(firstIncompleteIndex(COMPLETE)).toBe(PREVIEW_INDEX);
  });
});

describe('sectionProgress', () => {
  it('fills the sections behind the current step and the part of the current one', () => {
    expect(sectionProgress(0).map((s) => s.done)).toEqual([1, 0, 0, 0, 0]);
    expect(sectionProgress(2).map((s) => s.done)).toEqual([3, 0, 0, 0, 0]);
    expect(sectionProgress(3).map((s) => s.done)).toEqual([3, 1, 0, 0, 0]);
    expect(sectionProgress(6).map((s) => s.done)).toEqual([3, 1, 1, 2, 0]);
    expect(sectionProgress(8).map((s) => s.done)).toEqual([3, 1, 1, 3, 1]);
  });

  it('each section is as long as its number of questions', () => {
    expect(sectionProgress(0).map((s) => s.total)).toEqual([3, 1, 1, 3, 1]);
  });
});

describe('parseBirthdate', () => {
  const today = new Date(2026, 11, 1);
  it('accepts an adult and returns the ISO date', () => {
    expect(parseBirthdate('1', '5', '1992', today)).toEqual({ status: 'ok', iso: '1992-05-01' });
  });
  it('is incomplete until every field is filled and the year has four digits', () => {
    expect(parseBirthdate('', '5', '1992', today).status).toBe('incomplete');
    expect(parseBirthdate('1', '5', '199', today).status).toBe('incomplete');
  });
  it('rejects dates that do not exist or are out of range', () => {
    expect(parseBirthdate('31', '2', '1992', today).status).toBe('invalid');
    expect(parseBirthdate('1', '13', '1992', today).status).toBe('invalid');
    expect(parseBirthdate('1', '1', '1900', today).status).toBe('invalid');
  });
  it('gates under 18, to the day', () => {
    expect(parseBirthdate('2', '12', '2008', today).status).toBe('under18');
    expect(parseBirthdate('1', '12', '2008', today).status).toBe('ok');
  });
});
