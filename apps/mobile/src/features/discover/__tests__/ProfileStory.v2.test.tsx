import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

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

describe('ProfileStory: "You both…" strip', () => {
  it('shows up to three shared items right under the hero, before the Why you two card', () => {
    renderStory({ details: SHARED }, { reasons: reasonsFor(SHARED) });
    const strip = screen.getByTestId('shared-strip');
    expect(within(strip).getByText('You both…').props.accessibilityRole).toBe('header');
    expect(within(strip).getAllByTestId('shared-chip')).toHaveLength(3);
    expect(within(strip).getByText('Wants kids')).toBeTruthy();
    expect(within(strip).getByText('Hiking')).toBeTruthy();
    expect(within(strip).getByText('Dutch')).toBeTruthy();
    const [stripAt, whyAt] = order('shared-strip', 'why-you-two');
    expect(stripAt).toBeGreaterThan(-1);
    expect(stripAt).toBeLessThan(whyAt);
  });

  it('is absent when nothing is shared, and never lists religion or politics', () => {
    const sensitive = { religion: 'OTHER', politics: 'CENTRE' };
    renderStory({ details: sensitive }, { reasons: reasonsFor(sensitive) });
    expect(screen.queryByTestId('shared-strip')).toBeNull();
    expect(screen.queryByText('You both…')).toBeNull();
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
    expect(screen.getByLabelText("180 cm, Master's degree, Nurse, Dutch, English, Looking for: Kindness")).toBeTruthy();
    const lifestyle = screen.getByLabelText(/Wants kids/);
    expect(lifestyle.props.accessibilityLabel.split(', ')).toHaveLength(6);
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
  it('ends with the location card, then Report and Block, in that order', () => {
    renderStory({ distanceKm: 4, details: { homeCity: 'Amsterdam', interests: ['hiking'] } });
    expect(screen.getByText('Lives in Amsterdam · 4 km away')).toBeTruthy();
    expect(screen.getByText('Location').props.accessibilityRole).toBe('header');
    const [interestsAt, locationAt, endAt] = order('Interests', 'details-location', 'profile-end-actions');
    expect(interestsAt).toBeLessThan(locationAt);
    expect(locationAt).toBeLessThan(endAt);
  });

  it('shows no location at the top any more', () => {
    renderStory({ distanceKm: 4, details: { homeCity: 'Amsterdam' }, bio: 'Hello there' });
    const [bioAt, locationAt] = order('Hello there', 'details-location');
    expect(bioAt).toBeLessThan(locationAt);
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

  it('has no safety controls without a handler, and keeps the location card (the editor preview)', () => {
    renderStory({ details: { homeCity: 'Utrecht' } }, { safety: undefined });
    expect(screen.queryByTestId('profile-end-actions')).toBeNull();
    expect(screen.queryByTestId('story-overflow')).toBeNull();
    expect(screen.getByText('Lives in Utrecht')).toBeTruthy();
  });
});

describe('ProfileStory: gender, nudge and bottom space', () => {
  it('puts gender first in Basics instead of a lone chip at the end', () => {
    renderStory({ gender: 'WOMAN', details: { heightCm: 170 } });
    expect(screen.getByLabelText('Woman, 170 cm')).toBeTruthy();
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

  it('keeps the measured bar height plus one gutter below the content, no more', () => {
    renderStory({}, { actions: { onPass: jest.fn(), onLike: jest.fn(), onSignal: jest.fn() } });
    fireEvent(screen.getByTestId('story-action-bar-wrap'), 'layout', { nativeEvent: { layout: { height: 120 } } });
    const style = StyleSheet.flatten(screen.getByTestId('profile-story').props.contentContainerStyle);
    expect(style.paddingBottom).toBe(120 + 20);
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
