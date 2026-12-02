import { sharedStrip, whyYouTwo, type WhyMe, type WhyThem } from '../whyYouTwo';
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

  it('should_keep_verified_after_the_details_and_drop_a_same_prompt_when_something_stronger_is_shared', () => {
    const mineSome = me({ smoking: 'NEVER' }, { verified: true, promptQuestionIds: ['q-a'] });
    const theirsSome = them(
      { smoking: 'NEVER' },
      { badges: ['verified'], prompts: [{ prompt: { id: 'q-a', text: 'A' } }] },
    );
    expect(keys(mineSome, theirsSome)).toEqual(['smoking', 'verified']);
  });

  it('should_show_a_same_prompt_only_as_a_last_resort_and_only_once', () => {
    const mineOnly = me({}, { promptQuestionIds: ['q-a', 'q-b'] });
    const theirsOnly = them(
      {},
      { prompts: [{ prompt: { id: 'q-a', text: 'A' } }, { prompt: { id: 'q-b', text: 'B' } }] },
    );
    expect(keys(mineOnly, theirsOnly)).toEqual(['prompt-q-a']);
  });

  it('should_name_shared_values_but_never_causes', () => {
    const shared: PublicProfileDetails = {
      values: ['kindness', 'patience', 'empathy'],
      causes: ['equality', 'lgbtq_rights', 'refugees', 'environment'],
    };
    const reasons = whyYouTwo(me(shared), them(shared));
    expect(reasons.map((r) => r.key)).toEqual(['values']);
    expect(reasons[0].text).toBe('You both value Kindness and Patience');
    expect(whyYouTwo(me({ causes: ['environment'] }), them({ causes: ['environment'] }))).toEqual([]);
  });

  it('should_rank_values_after_interests_and_before_languages', () => {
    const shared: PublicProfileDetails = { values: ['kindness'], interests: ['hiking'], languages: ['nl'], kidsWants: 'WANTS' };
    expect(keys(me(shared), them(shared))).toEqual(['familyPlans', 'interests', 'values', 'languages']);
  });
});

describe('sharedStrip', () => {
  const stripFor = (a: PublicProfileDetails, b: PublicProfileDetails, extra: Partial<WhyMe & WhyThem> = {}) =>
    sharedStrip(whyYouTwo(me(a, { datingMode: extra.datingMode ?? null }), them(b, { datingMode: extra.datingMode ?? null })));

  it('should_give_plain_chip_labels_with_a_decorative_emoji', () => {
    const chips = stripFor({ interests: ['hiking'] }, { interests: ['hiking'] });
    expect(chips).toEqual([{ key: 'interest-hiking', emoji: expect.any(String), label: 'Hiking' }]);
  });

  it('should_hold_at_most_three_chips', () => {
    const shared: PublicProfileDetails = {
      kidsWants: 'WANTS',
      interests: ['hiking', 'cooking', 'reading'],
      values: ['kindness', 'patience'],
      languages: ['nl', 'en'],
    };
    expect(stripFor(shared, shared)).toHaveLength(3);
  });

  it('should_give_every_reason_its_first_chip_before_a_second_one', () => {
    const shared: PublicProfileDetails = {
      kidsWants: 'WANTS',
      interests: ['hiking', 'cooking', 'reading'],
      languages: ['nl'],
    };
    expect(stripFor(shared, shared).map((c) => c.label)).toEqual(['Wants kids', 'Hiking', 'Dutch']);
  });

  it('should_fill_the_strip_with_more_interests_when_little_else_is_shared', () => {
    const shared: PublicProfileDetails = { interests: ['hiking', 'cooking', 'reading', 'yoga'] };
    expect(stripFor(shared, shared).map((c) => c.label)).toEqual(['Hiking', 'Cooking', 'Reading']);
  });

  it('should_start_with_the_shared_intention', () => {
    const chips = stripFor({ interests: ['hiking'] }, { interests: ['hiking'] }, { datingMode: 'LONG_TERM' });
    expect(chips).toHaveLength(2);
    expect(chips[0].key).toBe('intention-LONG_TERM');
  });

  it('should_show_a_word_once_when_it_is_both_a_value_and_something_you_look_for', () => {
    const shared: PublicProfileDetails = { values: ['kindness'], lookingFor: ['kindness'] };
    expect(stripFor(shared, shared).map((c) => c.label)).toEqual(['Kindness']);
  });

  it('should_never_carry_religion_politics_or_causes_and_be_empty_without_a_shared_item', () => {
    const sensitive: PublicProfileDetails = { religion: 'OTHER', politics: 'CENTRE', causes: ['equality'] };
    expect(stripFor(sensitive, sensitive)).toEqual([]);
    expect(stripFor({ interests: ['hiking'] }, { interests: ['yoga'] })).toEqual([]);
    expect(sharedStrip([])).toEqual([]);
  });

  it('should_not_make_a_chip_for_verified_or_prompts', () => {
    expect(
      sharedStrip(
        whyYouTwo(me({}, { verified: true, promptQuestionIds: ['q'] }), them({}, { badges: ['verified'], prompts: [{ prompt: { id: 'q', text: 'Q' } }] })),
      ),
    ).toEqual([]);
  });
});

describe('whyYouTwo polish (T-162)', () => {
  it('should_label_the_family_plans_chip_with_the_plain_option_under_the_you_both_header', () => {
    const shared = { kidsWants: 'OPEN' };
    expect(whyYouTwo(me(shared), them(shared))[0].chips?.[0].label).toBe('Open to kids');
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
    expect(reasons[0].chips?.[0].label).toBe('Hiking');
  });
});
