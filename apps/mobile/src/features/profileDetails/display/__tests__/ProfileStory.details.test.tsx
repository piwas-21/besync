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
      insetTop={0}
      onOverflow={jest.fn()}
    />,
  );

describe('ProfileStory details blocks', () => {
  it('shows location, About me, interests, what they look for and languages', () => {
    renderStory({
      distanceKm: 12,
      details: {
        homeCity: 'Utrecht',
        heightCm: 178,
        kidsWants: 'WANTS',
        interests: ['hiking'],
        lookingFor: ['kindness'],
        languages: ['nl'],
      },
    });
    expect(screen.getByText('Lives in Utrecht')).toBeTruthy();
    expect(screen.getByText('12 km away')).toBeTruthy();
    expect(screen.getByLabelText('178 cm, Wants kids')).toBeTruthy();
    expect(screen.getByLabelText('Hiking')).toBeTruthy();
    expect(screen.getByLabelText('Kindness')).toBeTruthy();
    expect(screen.getByLabelText('Dutch')).toBeTruthy();
    expect(screen.getByText('About me').props.accessibilityRole).toBe('header');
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
    expect(screen.queryByText('About me')).toBeNull();
    expect(screen.queryByText('Interests')).toBeNull();
    expect(screen.queryByText('What I look for')).toBeNull();
    expect(screen.queryByText('Languages')).toBeNull();
    expect(screen.queryByTestId('details-location')).toBeNull();
    expect(screen.queryAllByTestId('detail-pill')).toHaveLength(0);
  });

  it('keeps gender and badge facts working next to the details', () => {
    renderStory({ gender: 'WOMAN', badges: ['verified'], details: { heightCm: 170 } });
    expect(screen.getByText('Woman')).toBeTruthy();
    expect(screen.getByText('170 cm')).toBeTruthy();
  });
});

describe('ProfileStory without onOverflow (the editor preview)', () => {
  it('shows no report or block control and no filter bar', () => {
    render(<ProfileStory profile={toPublicStoryProfile(publicProfile('1', {}))} reasons={[]} insetTop={0} />);
    expect(screen.queryByTestId('story-overflow')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report or block' })).toBeNull();
  });

  it('still shows it for Discover, which passes onOverflow', () => {
    renderStory({});
    expect(screen.getByTestId('story-overflow')).toBeTruthy();
  });
});
