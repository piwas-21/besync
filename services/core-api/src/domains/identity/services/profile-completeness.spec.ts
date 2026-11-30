import { computeProfileCompleteness, type CompletenessInput } from './profile-completeness';

const full: CompletenessInput = {
  photos: [{}, {}, {}],
  prompts: [{ answer: 'a' }, { answer: 'b' }],
  bio: 'Hello',
  kidsWants: 'WANTS',
  interests: ['a', 'b', 'c'],
  lookingFor: ['x'],
  languages: ['nl'],
  heightCm: 180,
  jobTitle: 'Dev',
  educationLevel: 'BACHELOR',
  exercise: 'OFTEN',
  drinking: 'NEVER',
  smoking: 'NEVER',
};

const doneOf = (input: CompletenessInput, key: string) =>
  computeProfileCompleteness(input).items.find((i) => i.key === key)!.done;

describe('computeProfileCompleteness', () => {
  it('should_score_0_with_all_items_not_done_for_empty_profile', () => {
    const result = computeProfileCompleteness({});
    expect(result.score).toBe(0);
    expect(result.items).toHaveLength(11);
    expect(result.items.every((i) => !i.done)).toBe(true);
  });

  it('should_score_100_for_full_profile_with_items_in_contract_order', () => {
    const result = computeProfileCompleteness(full);
    expect(result.score).toBe(100);
    expect(result.items.map((i) => i.key)).toEqual([
      'photos',
      'prompts',
      'bio',
      'familyPlans',
      'interests',
      'lookingFor',
      'languages',
      'height',
      'job',
      'education',
      'lifestyle',
    ]);
    expect(result.items.reduce((s, i) => s + i.weight, 0)).toBe(100);
    expect(result.items.filter((i) => i.keyField).map((i) => i.key)).toEqual([
      'familyPlans',
      'interests',
      'lookingFor',
      'languages',
    ]);
  });

  it('should_need_3_photos', () => {
    expect(doneOf({ photos: [{}, {}] }, 'photos')).toBe(false);
    expect(doneOf({ photos: [{}, {}, {}] }, 'photos')).toBe(true);
  });

  it('should_need_2_answered_prompts', () => {
    expect(doneOf({ prompts: [{ answer: 'a' }] }, 'prompts')).toBe(false);
    expect(doneOf({ prompts: [{ answer: 'a' }, { answer: 'b' }] }, 'prompts')).toBe(true);
    expect(doneOf({ prompts: [{ answer: 'a' }, { answer: '   ' }] }, 'prompts')).toBe(false);
  });

  it('should_count_voice_only_prompt', () => {
    expect(
      doneOf({ prompts: [{ answer: 'a' }, { answer: '', voiceUrl: 'https://v/1.m4a' }] }, 'prompts')
    ).toBe(true);
  });

  it('should_not_count_blank_bio_or_job', () => {
    expect(doneOf({ bio: '  \n ' }, 'bio')).toBe(false);
    expect(doneOf({ bio: null }, 'bio')).toBe(false);
    expect(doneOf({ jobTitle: '   ' }, 'job')).toBe(false);
    expect(doneOf({ jobTitle: 'Nurse' }, 'job')).toBe(true);
  });

  it('should_need_3_interests_1_lookingFor_1_language', () => {
    expect(doneOf({ interests: ['a', 'b'] }, 'interests')).toBe(false);
    expect(doneOf({ interests: ['a', 'b', 'c'] }, 'interests')).toBe(true);
    expect(doneOf({ lookingFor: [] }, 'lookingFor')).toBe(false);
    expect(doneOf({ lookingFor: ['x'] }, 'lookingFor')).toBe(true);
    expect(doneOf({ languages: [] }, 'languages')).toBe(false);
    expect(doneOf({ languages: ['nl'] }, 'languages')).toBe(true);
  });

  it('should_count_any_stored_enum_value_including_prefer_not_to_say', () => {
    expect(doneOf({ kidsWants: 'PREFER_NOT_TO_SAY' }, 'familyPlans')).toBe(true);
    expect(doneOf({ educationLevel: 'PREFER_NOT_TO_SAY' }, 'education')).toBe(true);
    expect(doneOf({ heightCm: 150 }, 'height')).toBe(true);
    expect(doneOf({ heightCm: null }, 'height')).toBe(false);
  });

  it('should_require_all_three_lifestyle_fields', () => {
    expect(doneOf({ ...full, smoking: null }, 'lifestyle')).toBe(false);
    expect(doneOf({ ...full, drinking: undefined }, 'lifestyle')).toBe(false);
    expect(doneOf({ ...full, exercise: null }, 'lifestyle')).toBe(false);
    expect(doneOf(full, 'lifestyle')).toBe(true);
  });

  it('should_ignore_religion_politics_and_star_sign', () => {
    const base = computeProfileCompleteness(full);
    const extra = computeProfileCompleteness({
      ...full,
      religion: 'X',
      politics: 'Y',
      starSign: 'LEO',
    } as CompletenessInput);
    expect(extra).toEqual(base);
  });

  it('should_not_mutate_input', () => {
    const input = JSON.parse(JSON.stringify(full));
    const snapshot = JSON.parse(JSON.stringify(full));
    computeProfileCompleteness(input);
    expect(input).toEqual(snapshot);
  });
});
