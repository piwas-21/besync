import { pickSharedChip, whyYouTwo, type WhyMe, type WhyThem } from '../whyYouTwo';
import type { PublicProfileDetails } from '../../profileDetails/types';

const them = (details: PublicProfileDetails, over: Partial<WhyThem> = {}): WhyThem => ({
  datingMode: null,
  badges: [],
  prompts: [],
  details,
  ...over,
});
const me = (details: PublicProfileDetails, over: Partial<WhyMe> = {}): WhyMe => ({
  datingMode: null,
  verified: false,
  promptQuestionIds: [],
  details,
  ...over,
});
const texts = (m: WhyMe, t: WhyThem) => whyYouTwo(m, t).map((r) => r.text);
const keys = (m: WhyMe, t: WhyThem) => whyYouTwo(m, t).map((r) => r.key);

describe('whyYouTwo details (T-117)', () => {
  it('should_name_up_to_three_shared_interests_in_one_line', () => {
    const mine = me({ interests: ['hiking', 'cooking', 'jazz_not_a_key', 'reading', 'yoga'] });
    const theirs = them({ interests: ['yoga', 'reading', 'cooking', 'hiking', 'jazz_not_a_key'] });
    expect(texts(mine, theirs)).toEqual(['You both like Hiking, Cooking and Reading']);
  });

  it('should_name_a_single_shared_interest_without_a_list_join', () => {
    expect(texts(me({ interests: ['hiking', 'yoga'] }), them({ interests: ['hiking'] }))).toEqual([
      'You both like Hiking',
    ]);
  });

  it('should_show_family_plans_smoking_looking_for_and_languages_when_shared', () => {
    const shared: PublicProfileDetails = {
      kidsWants: 'WANTS',
      smoking: 'NEVER',
      lookingFor: ['kindness', 'humour', 'honesty'],
      languages: ['nl', 'en', 'de'],
    };
    expect(keys(me(shared), them(shared))).toEqual(['familyPlans', 'lookingFor', 'languages', 'smoking']);
    expect(texts(me(shared), them(shared))).toEqual([
      'Family plans in common: Wants kids',
      'You both look for Kindness and Humour',
      'You both speak Dutch and English',
      "You both don't smoke",
    ]);
  });

  it('should_show_nothing_when_values_differ', () => {
    expect(
      whyYouTwo(
        me({ kidsWants: 'WANTS', smoking: 'NEVER', interests: ['hiking'], languages: ['nl'], lookingFor: ['kindness'] }),
        them({
          kidsWants: 'OPEN',
          smoking: 'REGULARLY',
          interests: ['yoga'],
          languages: ['en'],
          lookingFor: ['humour'],
        }),
      ),
    ).toEqual([]);
  });

  it('should_be_empty_when_the_other_person_has_no_details_or_the_viewer_has_none', () => {
    expect(whyYouTwo(me({ kidsWants: 'WANTS' }), { datingMode: null, badges: [], prompts: [] })).toEqual([]);
    expect(
      whyYouTwo({ datingMode: null, verified: false, promptQuestionIds: [] }, them({ kidsWants: 'WANTS' })),
    ).toEqual([]);
  });

  it('should_never_match_prefer_not_to_say_on_either_side', () => {
    const value = { kidsWants: 'PREFER_NOT_TO_SAY', smoking: 'PREFER_NOT_TO_SAY', interests: ['PREFER_NOT_TO_SAY'] };
    expect(whyYouTwo(me(value), them(value))).toEqual([]);
    expect(whyYouTwo(me({ smoking: 'NEVER' }), them({ smoking: 'PREFER_NOT_TO_SAY' }))).toEqual([]);
  });

  it('should_never_match_unknown_keys_even_when_both_sides_have_them', () => {
    const value = {
      kidsWants: 'FROM_THE_FUTURE',
      smoking: 'FROM_THE_FUTURE',
      interests: ['teleporting'],
      lookingFor: ['telepathy'],
      languages: ['tlh'],
    };
    expect(whyYouTwo(me(value), them(value))).toEqual([]);
  });

  it('should_match_languages_case_insensitively', () => {
    expect(texts(me({ languages: ['NL'] }), them({ languages: ['nl'] }))).toEqual(['You both speak Dutch']);
  });

  it('should_never_compare_religion_politics_star_sign_height_job_education_or_home_city', () => {
    const excluded: PublicProfileDetails = {
      religion: 'OTHER',
      politics: 'CENTRE',
      starSign: 'LEO',
      heightCm: 180,
      jobTitle: 'Nurse',
      educationLevel: 'BACHELOR',
      homeCity: 'Amsterdam',
      exercise: 'OFTEN',
      drinking: 'SOCIALLY',
      kidsHas: 'NONE',
    };
    expect(whyYouTwo(me(excluded), them(excluded))).toEqual([]);
  });

  it('should_order_intention_details_verified_then_prompts_and_cap_at_five', () => {
    const shared: PublicProfileDetails = {
      kidsWants: 'WANTS',
      smoking: 'NEVER',
      interests: ['hiking'],
      lookingFor: ['kindness'],
      languages: ['nl'],
    };
    const mineAll = me(shared, { datingMode: 'LONG_TERM', verified: true, promptQuestionIds: ['q-a', 'q-b'] });
    const theirsAll = them(shared, {
      datingMode: 'LONG_TERM',
      badges: ['verified'],
      prompts: [{ prompt: { id: 'q-a', text: 'A' } }, { prompt: { id: 'q-b', text: 'B' } }],
    });
    expect(keys(mineAll, theirsAll)).toEqual(['intention', 'familyPlans', 'interests', 'lookingFor', 'languages']);
  });

  it('should_keep_verified_and_prompts_after_the_details_when_there_is_room', () => {
    const mineSome = me({ smoking: 'NEVER' }, { verified: true, promptQuestionIds: ['q-a'] });
    const theirsSome = them(
      { smoking: 'NEVER' },
      { badges: ['verified'], prompts: [{ prompt: { id: 'q-a', text: 'A' } }] },
    );
    expect(keys(mineSome, theirsSome)).toEqual(['smoking', 'verified', 'prompt-q-a']);
  });
});

describe('pickSharedChip', () => {
  const chipFor = (a: PublicProfileDetails, b: PublicProfileDetails) => pickSharedChip(whyYouTwo(me(a), them(b)));

  it('should_prefer_the_first_shared_interest_with_emoji_and_a_plain_accessible_label', () => {
    const chip = chipFor(
      { interests: ['hiking', 'cooking'], kidsWants: 'WANTS', languages: ['nl'] },
      { interests: ['cooking', 'hiking'], kidsWants: 'WANTS', languages: ['nl'] },
    );
    expect(chip?.label).toBe('Hiking');
    expect(chip?.emoji).toBeTruthy();
    expect(chip?.accessibilityLabel).toBe('You both like Hiking');
    expect(chip?.accessibilityLabel).not.toContain(chip?.emoji as string);
  });

  it('should_fall_back_to_family_plans_then_to_the_first_language', () => {
    expect(chipFor({ kidsWants: 'WANTS', languages: ['nl'] }, { kidsWants: 'WANTS', languages: ['nl'] })).toEqual({
      emoji: null,
      label: 'Both: Wants kids',
      accessibilityLabel: 'Family plans in common: Wants kids',
    });
    expect(chipFor({ languages: ['en', 'nl'] }, { languages: ['nl', 'en'] })).toEqual({
      emoji: null,
      label: 'English',
      accessibilityLabel: 'You both speak English',
    });
  });

  it('should_be_null_without_a_shared_item_and_for_reasons_that_are_not_chip_worthy', () => {
    expect(
      chipFor({ smoking: 'NEVER', lookingFor: ['kindness'] }, { smoking: 'NEVER', lookingFor: ['kindness'] }),
    ).toBeNull();
    expect(chipFor({ interests: ['hiking'] }, { interests: ['yoga'] })).toBeNull();
    expect(pickSharedChip([])).toBeNull();
  });
});

describe('whyYouTwo polish (T-162)', () => {
  it('should_say_it_is_shared_on_the_family_plans_chip_label', () => {
    const shared = { kidsWants: 'OPEN' };
    expect(whyYouTwo(me(shared), them(shared))[0].chip?.label).toBe('Both: Open to kids');
  });

  it.each([
    ['NEVER', "You both don't smoke"],
    ['SOCIALLY', 'You both smoke socially'],
    ['REGULARLY', 'You both smoke'],
    ['TRYING_TO_QUIT', 'You are both trying to quit smoking'],
  ])('should_use_a_natural_sentence_for_shared_smoking_%s', (value, text) => {
    expect(texts(me({ smoking: value }), them({ smoking: value }))).toEqual([text]);
  });

  it('should_compare_interest_keys_case_insensitively', () => {
    const reasons = whyYouTwo(me({ interests: ['Hiking', 'YOGA'] }), them({ interests: ['hiking', 'Yoga'] }));
    expect(reasons.map((r) => r.text)).toEqual(['You both like Hiking and Yoga']);
    expect(reasons[0].chip?.label).toBe('Hiking');
  });
});
