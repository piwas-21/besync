import React from 'react';
import { render, screen } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View {...props} /> };
});
jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));

import { ProfileStory } from '../../../discover/ProfileStory';
import { toPublicStoryProfile } from '../../../discover/storyModel';
import { publicProfile } from '../../../discover/__tests__/fixtures';
import type { PublicProfile } from '../../../../api/profile';

const renderStory = (over: Partial<PublicProfile>) =>
  render(
    <ProfileStory
      profile={toPublicStoryProfile(publicProfile('1', over))}
      reasons={[]}
      safety={{ onMore: jest.fn(), onReport: jest.fn(), onBlock: jest.fn() }}
    />,
  );

describe('ProfileStory details blocks', () => {
  it('shows the location card, Basics, Lifestyle, interests and values', () => {
    renderStory({
      distanceKm: 12,
      details: {
        homeCity: 'Utrecht',
        heightCm: 178,
        smoking: 'NEVER',
        interests: ['hiking'],
        lookingFor: ['kindness'],
        languages: ['nl'],
        values: ['patience'],
      },
    });
    expect(screen.getByLabelText('Location, Utrecht · 12 km away')).toBeTruthy();
    expect(screen.queryByTestId('details-location')).toBeNull();
    expect(screen.getByLabelText('Looking for: Kindness')).toBeTruthy();
    expect(screen.getByLabelText('Non-smoker')).toBeTruthy();
    expect(screen.getByLabelText('Hiking')).toBeTruthy();
    expect(screen.getByLabelText('Patience')).toBeTruthy();
    expect(screen.getByText('Basics').props.accessibilityRole).toBe('header');
    expect(screen.getByText('Lifestyle').props.accessibilityRole).toBe('header');
  });

  it('lets a 100-character job title wrap inside its pill', () => {
    const job = 'Senior product designer at an international healthcare company in Amsterdam Zuid, NL';
    renderStory({ details: { jobTitle: job.padEnd(100, 'x') } });
    const pill = screen.getAllByTestId('detail-pill')[0];
    expect(pill.props.style).toEqual(expect.objectContaining({ maxWidth: '100%' }));
    const label = screen.getByText(job.padEnd(100, 'x'));
    expect(label.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ flexShrink: 1 })]));
  });

  it('renders no block and no header when the details are empty', () => {
    renderStory({ details: {} });
    expect(screen.queryByText('Basics')).toBeNull();
    expect(screen.queryByText('Lifestyle')).toBeNull();
    expect(screen.queryByText('Interests')).toBeNull();
    expect(screen.queryByText('Qualities I value')).toBeNull();
    expect(screen.queryByText('Causes I care about')).toBeNull();
    expect(screen.queryByText('Location')).toBeNull();
    expect(screen.queryByTestId('details-location')).toBeNull();
    expect(screen.queryAllByTestId('detail-pill')).toHaveLength(0);
  });

  it('keeps gender and badge facts working next to the details', () => {
    renderStory({ gender: 'WOMAN', badges: ['verified'], details: { heightCm: 170, jobTitle: 'Nurse' } });
    expect(screen.getByText('Woman')).toBeTruthy();
    expect(screen.getByText('170 cm')).toBeTruthy();
    expect(screen.getByText('Nurse')).toBeTruthy();
  });
});

describe('ProfileStory without safety (the editor preview)', () => {
  it('shows no report or block control, at the name or at the end', () => {
    render(<ProfileStory profile={toPublicStoryProfile(publicProfile('1', {}))} reasons={[]} />);
    expect(screen.queryByTestId('story-overflow')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report or block' })).toBeNull();
    expect(screen.queryByTestId('profile-end-actions')).toBeNull();
  });

  it('still shows them for Discover and the public profile, which pass safety', () => {
    renderStory({});
    expect(screen.getByTestId('story-overflow')).toBeTruthy();
    expect(screen.getByTestId('profile-end-actions')).toBeTruthy();
  });
});
