import { buildBasics, buildDetailsView, buildLifestyle, buildLocation } from '../detailsModel';

const EMPTY = {
  location: [],
  basics: [],
  lifestyle: [],
  lookingFor: [],
  interests: [],
  favoriteInterest: null,
  values: [],
  causes: [],
  languages: [],
};

describe('buildBasics and buildLifestyle', () => {
  const all = {
    politics: 'CENTRE',
    starSign: 'LEO',
    kidsWants: 'WANTS',
    kidsHas: 'NONE',
    smoking: 'NEVER',
    cannabis: 'NEVER',
    drinking: 'SOCIALLY',
    exercise: 'ACTIVE',
    educationLevel: 'MASTERS',
    jobTitle: 'Nurse',
    heightCm: 178,
    religion: 'SPIRITUAL',
    languages: ['nl', 'en'],
    lookingFor: ['kindness', 'humour'],
  };

  it('puts height, education, work, languages and looking for in Basics, in a stable order', () => {
    const chips = buildBasics(all);
    expect(chips.map((c) => c.key)).toEqual([
      'heightCm',
      'educationLevel',
      'jobTitle',
      'languages',
      'lookingFor',
      'starSign',
    ]);
    expect(chips[0].label).toBe('178 cm');
    expect(chips.find((c) => c.key === 'languages')?.label).toBe('Dutch, English');
    expect(chips.find((c) => c.key === 'lookingFor')?.label).toBe('Looking for: Kindness, Humour');
  });

  it('puts exercise, drinking, smoking, cannabis, kids and family plans in Lifestyle, religion and politics last', () => {
    const chips = buildLifestyle(all);
    expect(chips.map((c) => c.key)).toEqual([
      'exercise',
      'drinking',
      'smoking',
      'cannabis',
      'kidsHas',
      'kidsWants',
      'religion',
      'politics',
    ]);
    expect(chips.find((c) => c.key === 'kidsWants')?.label).toBe('Wants kids');
  });

  it('gives every chip an icon, religion and politics included', () => {
    const chips = [...buildBasics(all), ...buildLifestyle(all)];
    expect(chips.filter((c) => c.icon === null)).toEqual([]);
    const icons = Object.fromEntries(chips.map((c) => [c.key, c.icon]));
    expect(icons.religion).toBe('religion');
    expect(icons.politics).toBe('politics');
  });

  it('prefixes the field name on religion and politics so a bare value is not ambiguous', () => {
    expect(buildLifestyle({ religion: 'SPIRITUAL', politics: 'LEFT' }).map((c) => c.label)).toEqual([
      'Religion: Spiritual',
      'Politics: Left',
    ]);
  });

  it('is empty without details and ignores blank text', () => {
    expect(buildBasics({})).toEqual([]);
    expect(buildLifestyle({})).toEqual([]);
    expect(buildBasics({ jobTitle: '   ', heightCm: 0, languages: [' '], lookingFor: [] })).toEqual([]);
  });

  it('never shows PREFER_NOT_TO_SAY', () => {
    expect(
      buildLifestyle({ religion: 'PREFER_NOT_TO_SAY', politics: 'PREFER_NOT_TO_SAY', smoking: 'PREFER_NOT_TO_SAY' }),
    ).toEqual([]);
  });

  it('falls back to a readable label for a key this build does not know', () => {
    expect(buildLifestyle({ exercise: 'TRIATHLETE' })[0].label).toBe('Triathlete');
  });

  it('does not mutate its input', () => {
    const input = { heightCm: 170, interests: ['hiking'] };
    const copy = JSON.parse(JSON.stringify(input));
    buildDetailsView(input, 5);
    expect(input).toEqual(copy);
  });
});

describe('buildLocation', () => {
  it('shows the city and the rounded distance', () => {
    expect(buildLocation({ homeCity: 'Utrecht' }, 12).map((l) => l.label)).toEqual(['Lives in Utrecht', '12 km away']);
  });

  it.each([
    [0, 'Less than 1 km away'],
    [100, '100+ km away'],
    [250, '100+ km away'],
  ])('distance %s reads %s', (km, text) => {
    expect(buildLocation({}, km).map((l) => l.label)).toEqual([text]);
  });

  it('has no distance line when absent or broken, and no block without a city either', () => {
    expect(buildLocation({}, undefined)).toEqual([]);
    expect(buildLocation({}, null)).toEqual([]);
    expect(buildLocation({}, -3)).toEqual([]);
    expect(buildLocation({ homeCity: 'Gent' }, undefined).map((l) => l.label)).toEqual(['Lives in Gent']);
  });
});

describe('buildDetailsView', () => {
  it('maps interests with emoji (unknown ones without), looking for and languages', () => {
    const view = buildDetailsView({
      interests: ['hiking', 'underwater_basket', 'hiking'],
      lookingFor: ['kindness', 'some_new_quality'],
      languages: ['nl', 'xx'],
    });
    expect(view.interests).toEqual([
      { key: 'hiking', label: 'Hiking', emoji: expect.any(String) },
      { key: 'underwater_basket', label: 'Underwater basket', emoji: null },
    ]);
    expect(view.lookingFor).toEqual(['Kindness', 'Some new quality']);
    expect(view.languages).toEqual(['Dutch', 'XX']);
  });

  it('is entirely empty for no details', () => {
    expect(buildDetailsView(undefined)).toEqual(EMPTY);
    expect(buildDetailsView({}, null)).toEqual(EMPTY);
  });
});

describe('duplicate labels', () => {
  it('shows a language once when two keys share a label', () => {
    expect(buildDetailsView({ languages: ['nl', 'NL', 'en'] }).languages).toEqual(['Dutch', 'English']);
  });
});

describe('buildDetailsView - profile data v2 (T-206)', () => {
  it('labels the favorite interest, values and causes with emoji', () => {
    const view = buildDetailsView({
      interests: ['hiking', 'yoga'],
      favoriteInterest: 'yoga',
      values: ['kindness', 'kindness', 'patience'],
      causes: ['animal_welfare'],
      cannabis: 'SOCIALLY',
    });
    expect(view.favoriteInterest).toEqual({ key: 'yoga', label: 'Yoga', emoji: expect.any(String) });
    expect(view.values.map((v) => v.label)).toEqual(['Kindness', 'Patience']);
    expect(view.causes).toEqual([{ key: 'animal_welfare', label: 'Animal welfare', emoji: expect.any(String) }]);
    expect(view.lifestyle.map((c) => c.label)).toContain('Uses cannabis socially');
  });

  it('ignores a favorite that is not among the interests, and unknown keys fall back', () => {
    expect(buildDetailsView({ interests: ['hiking'], favoriteInterest: 'yoga' }).favoriteInterest).toBeNull();
    const view = buildDetailsView({ values: ['grit'] });
    expect(view.values).toEqual([{ key: 'grit', label: 'Grit', emoji: null }]);
  });
});
