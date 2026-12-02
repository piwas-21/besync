import { toPublicStoryProfile, toStoryProfile } from '../storyModel';
import { feedProfile, publicProfile } from './fixtures';

describe('details and distance in the story', () => {
  it('uses the feed card details and distance until the public profile loads', () => {
    const feed = feedProfile('1', { details: { heightCm: 180 }, distanceKm: 12 });
    const story = toStoryProfile(feed, null);
    expect(story.details).toEqual({ heightCm: 180 });
    expect(story.details).not.toBe(feed.details);
    expect(story.distanceKm).toBe(12);
  });

  it('prefers the public profile once loaded', () => {
    const feed = feedProfile('1', { details: { heightCm: 180 }, distanceKm: 12 });
    const story = toStoryProfile(feed, publicProfile('1', { details: { jobTitle: 'Nurse' }, distanceKm: 0 }));
    expect(story.details).toEqual({ jobTitle: 'Nurse' });
    expect(story.distanceKm).toBe(0);
  });

  it('falls back to the feed when an older public profile has neither', () => {
    const feed = feedProfile('1', { details: { heightCm: 180 }, distanceKm: 12 });
    const story = toStoryProfile(feed, publicProfile('1'));
    expect(story.details).toEqual({ heightCm: 180 });
    expect(story.distanceKm).toBe(12);
  });

  it('is empty on a server without details', () => {
    expect(toStoryProfile(feedProfile('1'), null)).toMatchObject({ details: {}, distanceKm: null });
    expect(toPublicStoryProfile(publicProfile('1'))).toMatchObject({ details: {}, distanceKm: null });
  });

  it('carries the public profile details and distance', () => {
    const story = toPublicStoryProfile(publicProfile('1', { details: { homeCity: 'Utrecht' }, distanceKm: 100 }));
    expect(story).toMatchObject({ details: { homeCity: 'Utrecht' }, distanceKm: 100 });
  });
});
