import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));

import { ProfileStory } from '../ProfileStory';
import { StoryHero } from '../StoryHero';
import { ACTION_CLEARANCE } from '../layout';
import { toPublicStoryProfile } from '../storyModel';
import { whyYouTwo } from '../whyYouTwo';
import { publicProfile } from './fixtures';
import type { PublicProfile } from '../../../api/profile';
import type { PublicProfileDetails } from '../../profileDetails/types';

const safety = () => ({ onMore: jest.fn(), onReport: jest.fn(), onBlock: jest.fn() });

const story = (over: Partial<PublicProfile> = {}) => toPublicStoryProfile(publicProfile('1', over));

const renderStory = (over: Partial<PublicProfile> = {}, props: Partial<React.ComponentProps<typeof ProfileStory>> = {}) =>
  render(<ProfileStory profile={story(over)} reasons={[]} safety={safety()} {...props} />);

const SHARED: PublicProfileDetails = { interests: ['hiking', 'cooking'], kidsWants: 'WANTS', languages: ['nl'] };
const reasonsFor = (details: PublicProfileDetails) =>
  whyYouTwo(
    { datingMode: null, verified: false, promptQuestionIds: [], details },
    { datingMode: null, badges: [], prompts: [], details },
  );

/** Position of an element in the rendered tree order (document order of testIDs / texts). */
const order = (...ids: string[]) => {
  const json = JSON.stringify(screen.toJSON());
  return ids.map((id) => json.indexOf(id));
};

describe('StoryHero: a clean photo', () => {
  const profile = story({ displayName: 'Mila', age: 31, badges: ['verified'] });

  it('shows only the name, age, verified and intention on the photo', () => {
    render(<StoryHero profile={profile} height={400} />);
    expect(screen.getByText('Mila, 31').props.accessibilityRole).toBe('header');
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.queryByTestId('shared-chip')).toBeNull();
    expect(screen.queryByTestId('story-overflow')).toBeNull();
  });

  it('puts one 44pt "Report or block" button on the name row when it is given a handler', () => {
    const onMore = jest.fn();
    render(<StoryHero profile={profile} height={400} onMore={onMore} />);
    const button = screen.getByRole('button', { name: 'Report or block' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(StyleSheet.flatten(button.props.style)).toEqual(expect.objectContaining({ width: 44, height: 44 }));
    fireEvent.press(button);
    expect(onMore).toHaveBeenCalledTimes(1);
  });
});

describe('ProfileStory: the "You two" card', () => {
  it('is one card: shared items as chips on top, the sentences that need words below', () => {
    renderStory({ details: SHARED }, { reasons: reasonsFor(SHARED) });
    const card = screen.getByTestId('you-two');
    expect(within(card).getByText('You two').props.accessibilityRole).toBe('header');
    const chips = within(card).getAllByTestId('you-two-chip');
    expect(chips).toHaveLength(3);
    expect(within(card).getByText('Hiking')).toBeTruthy();
    expect(within(card).getByText('Cooking')).toBeTruthy();
    expect(within(card).getByText('Dutch')).toBeTruthy();
    const reasons = within(card).getAllByTestId('you-two-reason');
    expect(reasons).toHaveLength(1);
    expect(within(reasons[0]!).getByText(/want/i)).toBeTruthy();
    const [chipsAt, reasonAt] = order('you-two-chips', 'you-two-reason');
    expect(chipsAt).toBeGreaterThan(-1);
    expect(chipsAt).toBeLessThan(reasonAt);
  });

  it('replaces the old "You both…" strip and the "Why you two" card', () => {
    renderStory({ details: SHARED }, { reasons: reasonsFor(SHARED) });
    expect(screen.queryByTestId('shared-strip')).toBeNull();
    expect(screen.queryByTestId('why-you-two')).toBeNull();
    expect(screen.queryByText('You both…')).toBeNull();
    expect(screen.queryByText('Why you two')).toBeNull();
  });

  it('never says the intention again when the hero badge shows it', () => {
    const reasons = whyYouTwo(
      { datingMode: 'LONG_TERM', verified: false, promptQuestionIds: [], details: SHARED },
      { datingMode: 'LONG_TERM', badges: [], prompts: [], details: SHARED },
    );
    expect(reasons.map((r) => r.key)).toContain('intention');
    renderStory({ datingMode: 'LONG_TERM', details: SHARED }, { reasons });
    expect(screen.queryByText(/looking for: Long-term/i)).toBeNull();
    // The hero badge is the one place.
    expect(within(screen.getByTestId('hero-identity')).getByText('Long-term relationship')).toBeTruthy();
    expect(screen.getAllByText('Long-term relationship')).toHaveLength(1);
  });

  it('is not drawn when only the intention would be in it (the card would be empty)', () => {
    const reasons = whyYouTwo(
      { datingMode: 'LONG_TERM', verified: false, promptQuestionIds: [], details: {} },
      { datingMode: 'LONG_TERM', badges: [], prompts: [], details: {} },
    );
    renderStory({ datingMode: 'LONG_TERM' }, { reasons });
    expect(screen.queryByTestId('you-two')).toBeNull();
  });

  it('is absent when nothing is shared, and never lists religion or politics', () => {
    const sensitive = { religion: 'OTHER', politics: 'CENTRE' };
    renderStory({ details: sensitive }, { reasons: reasonsFor(sensitive) });
    expect(screen.queryByTestId('you-two')).toBeNull();
  });
});

describe('ProfileStory: Basics and Lifestyle chips', () => {
  const details: PublicProfileDetails = {
    heightCm: 180,
    educationLevel: 'MASTERS',
    jobTitle: 'Nurse',
    languages: ['nl', 'en'],
    lookingFor: ['kindness'],
    exercise: 'ACTIVE',
    drinking: 'SOCIALLY',
    smoking: 'NEVER',
    cannabis: 'NEVER',
    kidsHas: 'NONE',
    kidsWants: 'WANTS',
  };

  it('groups the chips under two headers', () => {
    renderStory({ details });
    expect(screen.getByText('Basics').props.accessibilityRole).toBe('header');
    expect(screen.getByText('Lifestyle').props.accessibilityRole).toBe('header');
    expect(screen.getByLabelText('Nurse, Looking for: Kindness')).toBeTruthy();
    const lifestyle = screen.getByLabelText(/Non-smoker/);
    expect(lifestyle.props.accessibilityLabel.split(', ')).toHaveLength(3);
    expect(order('Basics', 'Lifestyle')[0]).toBeLessThan(order('Basics', 'Lifestyle')[1]);
  });

  it('shows religion and politics only when visible, after the other lifestyle chips', () => {
    renderStory({ details: { smoking: 'NEVER', religion: 'SPIRITUAL', politics: 'PREFER_NOT_TO_SAY' } });
    const label = screen.getByLabelText(/Religion: Spiritual/).props.accessibilityLabel as string;
    expect(label.endsWith('Religion: Spiritual')).toBe(true);
    expect(screen.queryByText(/Politics/)).toBeNull();
  });

  it('reads each chip as plain text with no emoji in the label', () => {
    renderStory({ details: { interests: ['hiking'], values: ['kindness'] } });
    expect(screen.getByLabelText('Hiking')).toBeTruthy();
    expect(screen.getByLabelText('Kindness')).toBeTruthy();
  });
});

describe('ProfileStory: interests, favorite, values and causes', () => {
  it('leads the interests with "Loves {interest}" and does not repeat it as a chip', () => {
    renderStory({ details: { interests: ['hiking', 'yoga'], favoriteInterest: 'yoga' } });
    const favorite = screen.getByTestId('favorite-interest');
    expect(within(favorite).getByText('Loves Yoga')).toBeTruthy();
    expect(screen.getByLabelText('Loves Yoga, Hiking')).toBeTruthy();
    expect(screen.getAllByTestId('detail-pill')).toHaveLength(1);
  });

  it('has no highlight without a favorite', () => {
    renderStory({ details: { interests: ['hiking'] } });
    expect(screen.queryByTestId('favorite-interest')).toBeNull();
  });

  it('shows values and causes as chip sections with headers', () => {
    renderStory({ details: { values: ['kindness', 'patience'], causes: ['animal_welfare'] } });
    expect(screen.getByText('Qualities I value').props.accessibilityRole).toBe('header');
    expect(screen.getByText('Causes I care about').props.accessibilityRole).toBe('header');
    expect(screen.getByLabelText('Kindness, Patience')).toBeTruthy();
    expect(screen.getByLabelText('Animal welfare')).toBeTruthy();
  });
});

describe('ProfileStory: the end of the profile', () => {
  it('goes straight from the last card to Report and Block, with no location card', () => {
    renderStory({ distanceKm: 4, details: { homeCity: 'Amsterdam', interests: ['hiking'] } });
    expect(screen.queryByTestId('details-location')).toBeNull();
    const [interestsAt, endAt] = order('Interests', 'profile-end-actions');
    expect(interestsAt).toBeGreaterThan(-1);
    expect(interestsAt).toBeLessThan(endAt);
  });

  it('shows fewer than three vitals as one meta line under the name, not as a lone pill', () => {
    renderStory({ distanceKm: 4, details: { homeCity: 'Amsterdam' }, bio: 'Hello there' });
    expect(screen.queryByTestId('vitals-row')).toBeNull();
    expect(screen.queryByTestId('vital')).toBeNull();
    const identity = within(screen.getByTestId('hero-identity'));
    expect(identity.getByTestId('hero-meta').props.children).toBe('Amsterdam · 4 km away');
    // Between the name and the badges.
    const [nameAt, metaAt, badgeAt] = order('Person 1, 30', 'hero-meta', 'Long-term relationship');
    expect(nameAt).toBeLessThan(metaAt);
    expect(metaAt).toBeLessThan(badgeAt);
  });

  it('shows two vitals as one inline line, joined', () => {
    renderStory({ distanceKm: 4, details: { homeCity: 'Amsterdam', heightCm: 178 } });
    expect(screen.queryByTestId('vitals-row')).toBeNull();
    expect(screen.getByTestId('hero-meta').props.children).toBe('178 cm · Amsterdam · 4 km away');
  });

  it('keeps the vitals row from three facts up, and then no meta line', () => {
    renderStory({
      distanceKm: 4,
      details: { homeCity: 'Amsterdam', heightCm: 178, languages: ['nl'] },
      bio: 'Hello there',
    });
    expect(screen.getAllByTestId('vital')).toHaveLength(3);
    expect(screen.queryByTestId('hero-meta')).toBeNull();
    const [vitalsAt, bioAt] = order('vitals-row', 'Hello there');
    expect(vitalsAt).toBeLessThan(bioAt);
  });

  it('has neither row nor meta line without facts', () => {
    renderStory({});
    expect(screen.queryByTestId('vitals-row')).toBeNull();
    expect(screen.queryByTestId('hero-meta')).toBeNull();
  });

  it('offers two quiet text buttons that say what happens, wired to the report and block flows', () => {
    const handlers = safety();
    renderStory({ displayName: 'Sam' }, { safety: handlers });
    const end = screen.getByTestId('profile-end-actions');
    expect(within(end).getByText('Report Sam')).toBeTruthy();
    expect(within(end).getByText('Block Sam')).toBeTruthy();
    expect(within(end).getByText(/ends any chat/)).toBeTruthy();
    expect(within(end).getByText(/won't see you/)).toBeTruthy();
    fireEvent.press(within(end).getByRole('button', { name: 'Report Sam' }));
    expect(handlers.onReport).toHaveBeenCalledTimes(1);
    fireEvent.press(within(end).getByRole('button', { name: 'Block Sam' }));
    expect(handlers.onBlock).toHaveBeenCalledTimes(1);
  });

  it('opens the sheet from the "⋯" on the name row', () => {
    const handlers = safety();
    renderStory({}, { safety: handlers });
    fireEvent.press(screen.getByRole('button', { name: 'Report or block' }));
    expect(handlers.onMore).toHaveBeenCalledTimes(1);
  });

  it('has no safety controls without a handler, and keeps the facts (the editor preview)', () => {
    renderStory({ details: { homeCity: 'Utrecht' } }, { safety: undefined });
    expect(screen.queryByTestId('profile-end-actions')).toBeNull();
    expect(screen.queryByTestId('story-overflow')).toBeNull();
    expect(screen.getByTestId('hero-meta').props.children).toBe('Utrecht');
  });
});

describe('ProfileStory: gender, nudge and bottom space', () => {
  it('puts gender first in Basics instead of a lone chip at the end', () => {
    renderStory({ gender: 'WOMAN', details: { jobTitle: 'Nurse' } });
    expect(screen.getByLabelText('Woman, Nurse')).toBeTruthy();
    expect(screen.getAllByText('Woman')).toHaveLength(1);
  });

  it('leaves gender out when it is the only Basics item (no lone chip, no near-empty group)', () => {
    renderStory({ gender: 'WOMAN', details: {} });
    expect(screen.queryByText('Basics')).toBeNull();
    expect(screen.queryByText('Woman')).toBeNull();
  });

  it('has no slot for a nudge between their content', () => {
    renderStory({});
    expect(screen.queryByTestId('completeness-nudge')).toBeNull();
  });

  it('keeps the buttons, the fade and one gutter below the content, no more', () => {
    renderStory({}, { actions: { onPass: jest.fn(), onLike: jest.fn(), onSignal: jest.fn() } });
    const style = StyleSheet.flatten(screen.getByTestId('profile-story').props.contentContainerStyle);
    // 16 (from the bottom) + 60 (button) + 12 (fade) + 20 (gutter)
    expect(style.paddingBottom).toBe(ACTION_CLEARANCE);
    expect(ACTION_CLEARANCE).toBe(108);
  });

  it('caps the hero so its name stays clear of the floating buttons once the area is measured', () => {
    renderStory({}, { actions: { onPass: jest.fn(), onLike: jest.fn(), onSignal: jest.fn() } });
    const before = StyleSheet.flatten(screen.getByTestId('story-hero').props.style).height as number;
    act(() => {
      fireEvent(screen.getByTestId('profile-story'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 300 } },
      });
    });
    const after = StyleSheet.flatten(screen.getByTestId('story-hero').props.style).height as number;
    expect(after).toBe(300 - 88);
    expect(after).toBeLessThan(before);
  });

  it('does not cap or pad the story without buttons (the public profile, the editor preview)', () => {
    renderStory({});
    const style = StyleSheet.flatten(screen.getByTestId('profile-story').props.contentContainerStyle);
    expect(style.paddingBottom).toBe(32);
    expect(screen.queryByTestId('story-action-bar')).toBeNull();
  });

  it('puts one labelled Like button on photos after the first, never on the hero', () => {
    renderStory({}, { onLikeTarget: jest.fn() });
    expect(screen.getAllByRole('button', { name: 'Like photo 2 of 2' })).toHaveLength(1);
    expect(within(screen.getByLabelText('Person 1 photo 1')).queryByRole('button')).toBeNull();
  });
});

describe('ProfileStory: nothing floats over the photo', () => {
  it('has no top bar, counter or filter control of its own', () => {
    renderStory({});
    expect(screen.queryByTestId('discover-header')).toBeNull();
    expect(screen.queryByTestId('discover-filter-button')).toBeNull();
    expect(screen.queryByText(/likes left/)).toBeNull();
  });
});
