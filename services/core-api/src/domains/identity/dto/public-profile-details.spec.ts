/**
 * Public profile details (T-114): allow-list, visibility rules, and "no coordinates anywhere".
 */

import {
  PUBLIC_DETAILS_SELECT,
  toPublicProfileDetails,
  type ProfileDetailsSource,
} from './public-profile-details';
import { PUBLIC_PROFILE_SELECT, toPublicProfileView } from './public-profile.dto';

const FORBIDDEN_KEYS = ['lat', 'lng', 'latitude', 'longitude'];

/** Every key of a value, at any depth (objects and arrays). */
function allKeys(value: unknown, seen: string[] = []): string[] {
  if (Array.isArray(value)) {
    value.forEach((item) => allKeys(item, seen));
  } else if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    for (const [key, child] of Object.entries(value)) {
      seen.push(key);
      allKeys(child, seen);
    }
  }
  return seen;
}

const fullSource = (): ProfileDetailsSource => ({
  heightCm: 178,
  jobTitle: 'Product designer',
  homeCity: 'Utrecht',
  educationLevel: 'MASTERS',
  exercise: 'ACTIVE',
  drinking: 'SOCIALLY',
  smoking: 'NEVER',
  kidsHas: 'NONE',
  kidsWants: 'OPEN',
  starSign: 'LEO',
  languages: ['nl', 'en'],
  interests: ['hiking'],
  lookingFor: ['kindness'],
  religion: 'AGNOSTIC',
  religionVisible: true,
  politics: 'CENTRE',
  politicsVisible: true,
});

describe('toPublicProfileDetails', () => {
  it('returns every set detail', () => {
    expect(toPublicProfileDetails(fullSource())).toEqual({
      heightCm: 178,
      jobTitle: 'Product designer',
      homeCity: 'Utrecht',
      educationLevel: 'MASTERS',
      exercise: 'ACTIVE',
      drinking: 'SOCIALLY',
      smoking: 'NEVER',
      kidsHas: 'NONE',
      kidsWants: 'OPEN',
      starSign: 'LEO',
      languages: ['nl', 'en'],
      interests: ['hiking'],
      lookingFor: ['kindness'],
      religion: 'AGNOSTIC',
      politics: 'CENTRE',
    });
  });

  it('is an empty object when nothing is set (nulls, empty lists and empty text are omitted)', () => {
    expect(toPublicProfileDetails({})).toEqual({});
    expect(
      toPublicProfileDetails({
        heightCm: null,
        jobTitle: '',
        homeCity: null,
        educationLevel: null,
        languages: [],
        interests: [],
        lookingFor: [],
        religion: null,
        religionVisible: false,
      })
    ).toEqual({});
  });

  describe('religion and politics', () => {
    it('are hidden unless the owner made them visible', () => {
      const details = toPublicProfileDetails({
        ...fullSource(),
        religionVisible: false,
        politicsVisible: false,
      });
      expect(details).not.toHaveProperty('religion');
      expect(details).not.toHaveProperty('politics');
    });

    it('are hidden when the visible flag is missing', () => {
      const details = toPublicProfileDetails({
        ...fullSource(),
        religionVisible: undefined,
        politicsVisible: undefined,
      });
      expect(details).not.toHaveProperty('religion');
      expect(details).not.toHaveProperty('politics');
    });

    it('never show PREFER_NOT_TO_SAY, even when visible', () => {
      const details = toPublicProfileDetails({
        ...fullSource(),
        religion: 'PREFER_NOT_TO_SAY',
        politics: 'PREFER_NOT_TO_SAY',
      });
      expect(details).not.toHaveProperty('religion');
      expect(details).not.toHaveProperty('politics');
    });

    it('are hidden when the value was withdrawn (null) although the flag is still true', () => {
      const details = toPublicProfileDetails({
        ...fullSource(),
        religion: null,
        politics: null,
      });
      expect(details).not.toHaveProperty('religion');
      expect(details).not.toHaveProperty('politics');
    });

    it('never expose the visible flags themselves', () => {
      const keys = allKeys(toPublicProfileDetails(fullSource()));
      expect(keys).not.toContain('religionVisible');
      expect(keys).not.toContain('politicsVisible');
    });
  });

  it('copies the lists (the row is never aliased)', () => {
    const source = fullSource();
    const details = toPublicProfileDetails(source);
    details.interests!.push('x');
    expect(source.interests).toEqual(['hiking']);
  });

  it('only copies allow-listed keys: unknown or private columns on the row are dropped', () => {
    const details = toPublicProfileDetails({
      ...fullSource(),
      latitude: 52.1,
      longitude: 4.3,
      routineHash: 'h',
    } as ProfileDetailsSource);

    expect(allKeys(details).filter((k) => FORBIDDEN_KEYS.includes(k))).toEqual([]);
    expect(allKeys(details)).not.toContain('routineHash');
  });
});

describe('PUBLIC_DETAILS_SELECT', () => {
  it('lists exactly the detail columns and no location column', () => {
    expect(Object.keys(PUBLIC_DETAILS_SELECT).sort()).toEqual(
      [
        'cannabis',
        'causes',
        'drinking',
        'educationLevel',
        'exercise',
        'favoriteInterest',
        'heightCm',
        'homeCity',
        'interests',
        'jobTitle',
        'kidsHas',
        'kidsWants',
        'languages',
        'hiddenFields',
        'lookingFor',
        'politics',
        'politicsVisible',
        'religion',
        'religionVisible',
        'smoking',
        'starSign',
        'values',
      ].sort()
    );
    expect(Object.keys(PUBLIC_DETAILS_SELECT)).not.toEqual(expect.arrayContaining(['latitude']));
  });

  it('is part of the public profile select, which carries no coordinates at any depth', () => {
    expect(PUBLIC_PROFILE_SELECT).toMatchObject(PUBLIC_DETAILS_SELECT);
    expect(allKeys(PUBLIC_PROFILE_SELECT).filter((k) => FORBIDDEN_KEYS.includes(k))).toEqual([]);
  });
});

describe('hiddenFields (T-219)', () => {
  it('omits every hidden detail and keeps the rest', () => {
    const hidden = ['heightCm', 'jobTitle', 'starSign', 'languages'];
    const details = toPublicProfileDetails({ ...fullSource(), hiddenFields: hidden });
    for (const key of hidden) expect(details).not.toHaveProperty(key);
    expect(details).toMatchObject({ homeCity: 'Utrecht', smoking: 'NEVER', interests: ['hiking'] });
  });

  it('hides religion and politics even when their visible flags are on', () => {
    const details = toPublicProfileDetails({
      ...fullSource(),
      hiddenFields: ['religion', 'politics'],
    });
    expect(details).not.toHaveProperty('religion');
    expect(details).not.toHaveProperty('politics');
  });

  it('shows religion only when the visible flag is on AND it is not hidden', () => {
    const details = toPublicProfileDetails({
      ...fullSource(),
      religionVisible: false,
      hiddenFields: [],
    });
    expect(details).not.toHaveProperty('religion');
    expect(details).toHaveProperty('politics', 'CENTRE');
  });

  it('hides the favorite interest with its interests or on its own', () => {
    const base = { ...fullSource(), interests: ['hiking', 'yoga'], favoriteInterest: 'yoga' };
    expect(toPublicProfileDetails({ ...base, hiddenFields: ['interests'] })).not.toHaveProperty(
      'favoriteInterest'
    );
    const own = toPublicProfileDetails({ ...base, hiddenFields: ['favoriteInterest'] });
    expect(own).toMatchObject({ interests: ['hiking', 'yoga'] });
    expect(own).not.toHaveProperty('favoriteInterest');
  });

  it('never shows "Prefer not to say" for lifestyle answers', () => {
    const details = toPublicProfileDetails({
      ...fullSource(),
      drinking: 'PREFER_NOT_TO_SAY',
      smoking: 'PREFER_NOT_TO_SAY',
      cannabis: 'PREFER_NOT_TO_SAY',
    });
    expect(details).not.toHaveProperty('drinking');
    expect(details).not.toHaveProperty('smoking');
    expect(details).not.toHaveProperty('cannabis');
  });

  it('is part of the public select and never part of the public output', () => {
    expect(PUBLIC_DETAILS_SELECT.hiddenFields).toBe(true);
    const keys = allKeys(toPublicProfileDetails({ ...fullSource(), hiddenFields: ['heightCm'] }));
    expect(keys).not.toContain('hiddenFields');
  });

  it('leaves out of the public card every field whyYouTwo compares when it is hidden', () => {
    // whyYouTwo runs on the device over this public object: a hidden field cannot create a line.
    const compared = ['kidsWants', 'smoking', 'interests', 'lookingFor', 'languages'];
    const details = toPublicProfileDetails({ ...fullSource(), hiddenFields: compared });
    for (const key of compared) expect(details).not.toHaveProperty(key);
  });

  it('carries through toPublicProfileView', () => {
    const row = {
      userId: 'user-1',
      displayName: 'Ada',
      dateOfBirth: new Date('1995-05-15'),
      gender: null,
      bio: null,
      datingMode: 'OPEN_TO_EITHER',
      karmaScore: '5.0',
      gentlemanBadge: false,
      ladyBadge: false,
      badges: null,
      photos: [],
      prompts: [],
      user: null,
      ...fullSource(),
      hiddenFields: ['heightCm', 'cannabis'],
    };
    const view = toPublicProfileView(row, new Date('2026-11-29'), 12);
    expect(view.details).not.toHaveProperty('heightCm');
    expect(PUBLIC_PROFILE_SELECT).toMatchObject({ hiddenFields: true });
  });
});

describe('toPublicProfileView never carries coordinates (T-114)', () => {
  it('has no lat/lng/latitude/longitude key at any depth, even when the row has them', () => {
    const row = {
      userId: 'user-1',
      displayName: 'Ada',
      dateOfBirth: new Date('1995-05-15'),
      gender: null,
      bio: null,
      datingMode: 'OPEN_TO_EITHER',
      karmaScore: '5.0',
      gentlemanBadge: false,
      ladyBadge: false,
      badges: null,
      photos: [{ id: 'ph', url: 'https://cdn/1.jpg', isPrimary: true, order: 0 }],
      prompts: [],
      user: null,
      ...fullSource(),
      latitude: 52.37,
      longitude: 4.89,
      lat: 52.37,
      lng: 4.89,
    };

    const view = toPublicProfileView(row, new Date('2026-11-29'), 12);

    expect(view.distanceKm).toBe(12);
    expect(allKeys(view).filter((k) => FORBIDDEN_KEYS.includes(k))).toEqual([]);
    expect(JSON.stringify(view)).not.toContain('52.37');
  });
});
